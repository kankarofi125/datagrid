/** Wording and token layout shared by the receipts on the page, as a web page, a picture and a PDF. */
import type { BrandTone } from "@/lib/brand-colors";
import { formatPhoneDisplay, networkName } from "@/lib/phone";
import { formatNigeriaDateTime } from "@/lib/time";

/** The two sides of money received from another wallet. */
export type TransferIn = { sender: string; recipient: string };

/**
 * For the receiving row of a wallet transfer (`meta.direction === "IN"`, whose
 * `phone` is the sender's number). Null for everything else.
 */
export function transferInParties(
  service: string,
  meta: unknown,
  senderPhone: string | null,
  owner: { name: string | null; phoneLocal: string } | null
): TransferIn | null {
  const m = (meta ?? {}) as { direction?: unknown; fromName?: unknown };
  if (service !== "WALLET_TRANSFER" || m.direction !== "IN") return null;
  const party = (name: unknown, phone: string | null | undefined) => {
    const number = phone ? formatPhoneDisplay(phone) : "";
    return typeof name === "string" && name.trim()
      ? [name.trim(), number && `(${number})`].filter(Boolean).join(" ")
      : number || "DataGrid user";
  };
  return {
    sender: party(m.fromName, senderPhone),
    recipient: party(owner?.name, owner?.phoneLocal),
  };
}

/** Everything a receipt says about one order. */
export type ReceiptFacts = {
  orderRef: string;
  service: string;
  status: string;
  amount: number;
  phone?: string | null;
  networkCode?: string | null;
  meterNumber?: string | null;
  smartCardNumber?: string | null;
  customerName?: string | null;
  payerName?: string | null;
  /** Set only for money received from another wallet. */
  transferIn?: TransferIn | null;
  channel?: string | null;
  token?: string | null;
  tokenLabel?: string | null;
  planName?: string | null;
  /** Airtime or electricity delivered, when that is not what was paid. */
  faceValue?: number | null;
  issuedAt?: string | Date | null;
};

const SERVICE_NAMES: Record<string, string> = {
  DATA: "Data Bundle",
  AIRTIME: "Airtime Top-Up",
  ELECTRICITY: "Electricity Bill",
  CABLE: "Cable TV Subscription",
  EXAM_PIN: "Education PIN",
  IDENTITY: "Identity Verification",
  WALLET_FUND: "Wallet Deposit",
  WALLET_TRANSFER: "Wallet Transfer",
  COMMISSION_PAYOUT: "Commission Payout",
  MANUAL_CREDIT: "Wallet Adjustment",
};

export function receiptServiceName(service: string): string {
  return (
    SERVICE_NAMES[(service || "").toUpperCase()] ??
    (service || "").replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

export function receiptStatus(status: string): { label: string; headline: string; tone: BrandTone } {
  const s = (status || "").toUpperCase();
  if (s === "DELIVERED" || s === "COMPLETED" || s === "SUCCESS") {
    return { label: "Completed", headline: "Transaction successful", tone: "success" };
  }
  if (isWaiting(s)) return { label: "Processing", headline: "Transaction processing", tone: "warning" };
  if (s === "REFUNDED") return { label: "Refunded", headline: "Transaction refunded", tone: "neutral" };
  return {
    label: s ? s.charAt(0) + s.slice(1).toLowerCase() : "Failed",
    headline: "Transaction failed",
    tone: "danger",
  };
}

export function receiptChannel(r: Pick<ReceiptFacts, "channel" | "service">): string {
  if (r.channel) return r.channel;
  const s = (r.service || "").toUpperCase();
  if (s === "WALLET_FUND") return "Dedicated Virtual Account";
  if (s === "WALLET_TRANSFER") return "DataGrid Instant Transfer";
  if (s === "COMMISSION_PAYOUT") return "Commission Balance";
  return "DataGrid Wallet";
}

export function receiptDate(value: string | Date | null | undefined): string {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? `${formatNigeriaDateTime(date)} WAT` : "Issued instantly";
}

export type ReceiptCell = { label: string; value: string };

/**
 * Everything on the ticket apart from the state, the date and the amount, each fact once:
 * `top` is what was bought and for whom, `lines` the rest, one or two cells side by side.
 * The reference is not among them: it stands under the barcode. `money` writes an amount
 * the way the document can show it.
 */
export function receiptCells(
  r: ReceiptFacts,
  money: (naira: number) => string
): { top: ReceiptCell[][]; lines: ReceiptCell[][] } {
  const cell = (label: string, value: string | null | undefined): ReceiptCell[] => (value ? [{ label, value }] : []);
  const service = cell("Service", receiptServiceName(r.service));
  const product = cell("Product", r.planName);
  const paidWith = cell("Paid with", receiptChannel(r));
  const numbers = [
    ...cell("Meter number", r.meterNumber),
    ...cell("Smartcard or IUC", r.smartCardNumber),
    ...cell("Recipient", r.transferIn ? null : r.phone && formatPhoneDisplay(r.phone)),
  ];
  const top = r.transferIn
    ? [...cell("Sender", r.transferIn.sender), ...cell("Recipient", r.transferIn.recipient)]
    : [...(product.length ? product : service), ...(numbers.length ? numbers.slice(0, 1) : paidWith)];
  const rest = [
    ...service,
    ...product,
    ...valueRows(r.service, r.amount, r.faceValue).map((row) => ({ label: row.label, value: money(row.naira) })),
    ...numbers,
    ...cell("Network", networkName(r.networkCode)),
    ...cell("Customer", r.customerName),
    ...cell("Account holder", r.transferIn ? null : r.payerName),
    ...paidWith,
    ...cell("Status", receiptStatus(r.status).label),
  ].filter((c) => !top.some((t) => t.label === c.label));
  return { top: sideBySide(top), lines: sideBySide(rest) };
}

/** Pairs short cells; a long one gets a line of its own, and the next short one moves up. */
function sideBySide(cells: ReceiptCell[]): ReceiptCell[][] {
  const lines: ReceiptCell[][] = [];
  let open: ReceiptCell[] | null = null;
  for (const cell of cells) {
    if (cell.value.length > 26) {
      lines.push([cell]);
    } else if (open) {
      open.push(cell);
      open = null;
    } else {
      lines.push((open = [cell]));
    }
  }
  return lines;
}

export function receiptAmountLabel(
  service: string,
  status: string,
  received = false
): string {
  const s = (status || "").toUpperCase();
  if (s === "REFUNDED") return "Amount refunded";
  if (s !== "DELIVERED" && s !== "SUCCESS" && s !== "COMPLETED") return "Amount";
  if (received) return "Amount received";
  return (service || "").toUpperCase() === "WALLET_FUND"
    ? "Amount credited"
    : "Amount paid";
}

/**
 * Airtime or electricity delivered, from an order's `meta`. Only saved when the wallet
 * paid more or less than that.
 */
export function faceValueOf(meta: unknown): number | null {
  const value = Number((meta as { faceValue?: unknown } | null)?.faceValue);
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** What was delivered, and the discount or charge on it. Empty when it cost exactly its value. */
export function valueRows(
  service: string,
  amount: number,
  faceValue: number | null | undefined
): { label: string; naira: number }[] {
  if (!faceValue) return [];
  const gap = Math.round((amount - faceValue) * 100) / 100;
  if (gap === 0) return [];
  return [
    { label: service.toUpperCase() === "AIRTIME" ? "Airtime" : "Electricity", naira: faceValue },
    { label: gap > 0 ? "Service charge" : "Discount", naira: Math.abs(gap) },
  ];
}

type TrailStep = { at: string; status: string; note?: string; label?: string };

const ORDER_FAILED = "This order could not be completed.";

export const ORDER_WAITING = "Waiting for the network to confirm";
/** Delivered, says the provider, but the token or pin never came. */
export const ORDER_NO_CODE =
  "The network confirmed this order but did not send the code. Report a problem on the receipt and we will get it for you.";
/** Why an order that was waiting ended in a refund. */
export const ORDER_ENDED = {
  failed: "The network could not complete this order.",
  not_found: "The network did not receive this order.",
  limit: "The network did not confirm this order in time.",
  interrupted: "This order was interrupted before it could finish.",
} as const;
const OUR_REASONS: readonly string[] = Object.values(ORDER_ENDED);

export const isWaiting = (status?: string | null) => status === "PENDING" || status === "PROCESSING";

/** What someone looking at a waiting order wants to know: is my money safe? */
export function waitingNote(service: string, status: string): string | null {
  // A top-up that is waiting took nothing from the wallet.
  if (!isWaiting(status) || service === "WALLET_FUND") return null;
  return "The network has not confirmed this yet. We keep checking. If it did not go through, your money comes back to your wallet automatically.";
}

function withCommas(note: string): string {
  return note.replace(
    /₦(\d{4,}(?:\.\d+)?)/g,
    (_, amount: string) =>
      `₦${Number(amount).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  );
}

/**
 * An order's history as customers may see it. Suppliers' replies and references
 * are stored in the same notes ("Insufficient balance, fund your wallet" is about
 * our balance with them, not the customer's), so only notes DataGrid writes
 * itself are kept. Admin pages show the originals.
 */
export function customerTrail<T extends TrailStep>(steps: T[]): T[] {
  let sentToSupplier = false;
  return steps.map((step) => {
    const raw = step.note || step.label || "";
    let note: string | undefined = raw;
    if (step.status === "PROCESSING") {
      sentToSupplier = true;
    } else if (step.status === "DELIVERED" && raw !== ORDER_NO_CODE) {
      if (!/^(?:To|From) |^(?:Scheduled success|Manual credit approved|Commission → main)$/.test(raw)) note = undefined;
    } else if (step.status === "REFUNDED") {
      if (!/^Auto-refund\b/.test(raw)) note = undefined;
    } else if (step.status === "FAILED" && sentToSupplier && !OUR_REASONS.includes(raw)) {
      const paused = /^(Data|Airtime|Electricity|Cable TV|Exam PIN) fulfillment is temporarily unavailable$/.exec(raw);
      note = paused ? `${paused[1]} is temporarily unavailable.` : ORDER_FAILED;
    }
    return { ...step, label: undefined, note: note ? withCommas(note) : undefined };
  });
}

/** The message for a failed payment. `error` can be a supplier's words once an order has failed. */
export function purchaseError(error: string | null | undefined, trail: TrailStep[]): string {
  const ended = trail.some((step) => step.status === "FAILED" || step.status === "REFUNDED");
  if (!ended) return error || ORDER_FAILED;
  return customerTrail(trail).find((step) => step.status === "FAILED")?.note ?? ORDER_FAILED;
}

/** The message for a failed meter or smartcard check; a supplier's own error text is replaced. */
export function numberCheckError(error: string | null | undefined): string {
  return error && /^(?:Select |Too many |Meter |Smartcard |(?:Electricity|Cable) validation is )/.test(error)
    ? error
    : "We could not check this number right now. Confirm it and try again.";
}

/** The message for a refunded identity check; only wording from our own service is passed on. */
export function identityRefundError(error: string | null | undefined): string {
  return error &&
    /^(?:Record not found in official registry|Upstream verification registry|Verification (?:service|registry) |This BVN is|Network error contacting verification|Identity verification service is)/.test(error)
    ? error
    : "This check could not be completed. Your wallet was refunded.";
}

/**
 * Splits a token string into separate tokens, each as the chunks it may wrap
 * between. A chunk keeps its trailing hyphen or space. An unbroken 20-digit
 * meter token is grouped in fours, the way meters and vendors print it.
 */
export function tokenChunks(value: string): string[][] {
  return value
    .split(/\s+\/\s+|\s*[|;,\n]\s*/)
    .map((token) => token.trim().replace(/^\d{20}$/, (t) => t.replace(/(\d{4})(?=\d)/g, "$1 ")).match(/[^-\s]*(?:-|\s+)|[^-\s]+/g) ?? [])
    .filter((chunks) => chunks.length > 0);
}

/** In a list of PINs each serial number starts a group of its own, with some space above it. */
export const startsPinGroup = (line: string, index: number) => index > 0 && /^\s*serial/i.test(line);

/** Greedy line fill that only breaks between chunks; each token starts a new line. */
export function tokenLines(
  value: string,
  fits: (line: string) => boolean
): string[] {
  const lines: string[] = [];
  for (const chunks of tokenChunks(value)) {
    let line = "";
    for (const chunk of chunks) {
      if (line && !fits((line + chunk).trimEnd())) {
        lines.push(line.trimEnd());
        line = "";
      }
      line += chunk;
    }
    lines.push(line.trimEnd());
  }
  return lines;
}
