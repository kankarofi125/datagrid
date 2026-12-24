import type { TxService } from "@prisma/client";

/**
 * Reads what a provider's reply says about one order. A refund or a delivery hangs on
 * this, so only a plain statement counts: a refused key, a server error or a word we do
 * not know is "no_answer", never "failed".
 */
export type OrderAnswer = {
  verdict: "delivered" | "failed" | "working" | "not_found" | "no_answer";
  /** Electricity token or exam pins, as saved on an order. */
  token?: string;
  /** What the provider charged us, in naira. */
  cost?: number;
  /** The provider's id for the order, when it was found in a list. */
  providerRef?: string;
  /** The reply names our number or our own reference. An id alone can be anyone's. */
  ours?: boolean;
  /** The provider's own words, for admins. */
  said?: string;
};
type Verdict = OrderAnswer["verdict"];

export type Asked = {
  service: TxService;
  /** The phone, meter or smartcard number. Exam pins have none. */
  recipient: string | null;
  /** The provider's id for the order, or the reference it was sent with. */
  ref: string;
  /** Our own reference, sent along with every order. */
  key: string;
  /** Data plan, and airtime or electricity in naira: tell two orders to one number apart. */
  plan?: string;
  value?: number;
};

type Fields = Record<string, unknown>;

const WORDS: Record<string, Verdict> = {
  successful: "delivered",
  success: "delivered",
  delivered: "delivered",
  completed: "delivered",
  complete: "delivered",
  failed: "failed",
  fail: "failed",
  unsuccessful: "failed",
  reversed: "failed",
  refunded: "failed",
  cancelled: "failed",
  canceled: "failed",
  declined: "failed",
  rejected: "failed",
  processing: "working",
  pending: "working",
  initiated: "working",
  queued: "working",
};

/** https://www.vtpass.com/documentation/response-codes/ */
const VTPASS_CODES: Record<string, Verdict> = {
  "016": "failed",
  "040": "failed",
  "089": "working",
  "091": "failed",
  "099": "working",
};
/** Turned down before anything was bought. VTpass: "any other response is pending". */
const VTPASS_REFUSED = new Set(
  "010 011 012 013 017 018 019 021 022 023 024 025 026 027 028 030 031 032 034 035 085 087".split(" ")
);
const VTPASS_REQUEST_ID = /^\d{12}[0-9a-f]{16}$/;

const NUMBER_FIELDS: Partial<Record<TxService, RegExp>> = {
  DATA: /phone|mobile|unique_element|recipient/i,
  AIRTIME: /phone|mobile|unique_element|recipient/i,
  ELECTRICITY: /meter(?!.*(?:token|type))|unique_element/i,
  CABLE: /card|iuc|unique_element/i,
};
const REF_FIELDS = /^(?:id|ident|ref|reference|customer_?ref|client_?ref|request_?id|order_?(?:id|no)|trans(?:action)?_?id)$/i;
const TOKEN_FIELDS = /^(?:token|purchased_code|main_?token|meter_?token)$/i;

/** Alrahuz numbers each kind of order separately; the prefix says which page to ask. */
const REF_PREFIX: Partial<Record<TxService, string>> = {
  AIRTIME: "topup:",
  ELECTRICITY: "bill:",
  CABLE: "cable:",
  EXAM_PIN: "epin:",
};
export const alrahuzRef = (service: TxService, id: string) => `${REF_PREFIX[service] ?? ""}${id}`;
export const bareRef = (ref: string) => ref.replace(/^(?:topup|bill|cable|epin):/, "");

const isFields = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The order first, then whatever is wrapped around it. */
function layersOf(body: unknown): Fields[] {
  if (!isFields(body)) return [];
  const inner = [body.data, body.content, body.transaction, body.order].filter(isFields);
  return [...inner.map((layer) => layer.transactions).filter(isFields), ...inner, body];
}

function valuesOf(layers: Fields[], field: RegExp): string[] {
  return layers.flatMap((layer) =>
    Object.entries(layer)
      .filter(([name, value]) => field.test(name) && (typeof value === "string" || typeof value === "number"))
      .map(([, value]) => String(value).trim())
      .filter(Boolean)
  );
}

const digits = (value: string) => value.replace(/\D/g, "");

function numbersIn(layers: Fields[], service: TxService): string[] {
  const field = NUMBER_FIELDS[service];
  return field ? valuesOf(layers, field).map(digits).filter((number) => number.length >= 7) : [];
}

const isNumber = (a: string, b: string | null) => Boolean(b) && a.slice(-10) === digits(b!).slice(-10);

const toNumber = (value: string | undefined) => Number(value?.replace(/[₦,\s]/g, ""));

function naira(layers: Fields[]): number | undefined {
  for (const field of [/^paid_amount$/i, /^plan_amount$/i, /^total_amount$/i, /^amount_?charged$/i]) {
    const amount = toNumber(valuesOf(layers, field)[0]);
    if (amount > 0) return amount;
  }
  return undefined;
}

/** Same layout as pins that arrive with the order itself. */
function pinsIn(layers: Fields[]): string | undefined {
  for (const layer of layers) {
    const list = [layer.pins, layer.cards, layer.data].find(Array.isArray);
    const pins = list
      ? list.map((entry: unknown) => {
          if (!isFields(entry)) return String(entry ?? "").trim();
          const serial = valuesOf([entry], /^serial$/i)[0];
          const pin = valuesOf([entry], /^pin$/i)[0] ?? valuesOf([entry], /^(?:token|code)$/i)[0];
          return serial && pin ? `Serial ${serial}, Pin ${pin}` : pin || serial || "";
        })
      : valuesOf([layer], /^pins?$/i).flatMap((text) => text.split(/[\n,;]+/).map((pin) => pin.trim()));
    if (pins.some(Boolean)) return pins.filter(Boolean).join(" | ");
  }
  return undefined;
}

function wordIn(layers: Fields[]): Verdict | null {
  const spoken = layers.findIndex((layer) => valuesOf([layer], /^status$/i).length > 0);
  if (spoken < 0) return null;
  const words = valuesOf([layers[spoken]], /^status$/i).map((word) => word.toLowerCase());
  // Around an order that does not say how it went, "success" is about the question.
  if (spoken > 0 && words.includes("success")) return null;
  const said = new Set(words.map((word) => WORDS[word.replace(/^transaction[_ ]/, "")]));
  return said.size === 1 ? [...said][0] ?? null : null;
}

/** https://www.clubkonnect.com/APIParaGetDisputeResolutionV1.asp */
function clubKonnect(code: number): Verdict {
  if (code === 200) return "delivered";
  // 201 and 299 also say ORDER_COMPLETED, though the network has not replied.
  if ((code >= 100 && code < 400) || (code >= 600 && code < 700)) return "working";
  // 521 is an order that ended earlier, without saying how.
  if ((code >= 500 && code < 600 && code !== 521) || code === 899) return "failed";
  return "no_answer";
}

/** These answer with a code of their own for every outcome. */
const HAS_CODES = new Set(["vtpass", "clubkonnect"]);

function verdictOf(provider: string, layers: Fields[], ref = ""): Verdict {
  if (provider === "vtpass") {
    const code = valuesOf(layers, /^code$/i)[0] ?? "";
    if (code === "000") return wordIn(layers) ?? "no_answer";
    if (code === "015" && VTPASS_REQUEST_ID.test(ref)) return "not_found";
    return VTPASS_CODES[code] ?? "no_answer";
  }
  if (provider === "clubkonnect") return clubKonnect(Number(valuesOf(layers, /^status_?code$/i)[0]));
  return wordIn(layers) ?? "no_answer";
}

/** An order was turned down, for a reason that has nothing to do with the network. */
function refused(provider: string, layers: Fields[]): boolean {
  if (provider === "vtpass") return VTPASS_REFUSED.has(valuesOf(layers, /^code$/i)[0] ?? "");
  const code = Number(valuesOf(layers, /^status_?code$/i)[0]);
  // 412 is retried by ClubKonnect itself. Without a code, only named refusals count.
  if (code) return code >= 400 && code < 499 && code !== 412;
  return /^(?!ORDER_)\w/.test(valuesOf(layers, /^status$/i)[0] ?? "");
}

/**
 * Whether the reply to an order leaves open how it went, where the engine's connector would
 * take it for a sale or a refusal. Other statuses than 2xx are read right by the connectors.
 */
export function leftOpen(provider: string, reply: { http: number; body: unknown }): boolean {
  if (reply.http < 200 || reply.http > 299) return false;
  const layers = layersOf(reply.body);
  if (layers.length === 0) return true;
  const verdict = verdictOf(provider, layers);
  if (HAS_CODES.has(provider)) {
    return verdict !== "delivered" && verdict !== "failed" && !refused(provider, layers);
  }
  const saysSomething = layers.some((layer) => layer.error != null || layer.pins != null) || valuesOf(layers, REF_FIELDS).length > 0;
  return verdict === "no_answer" && !saysSomething;
}

/** Whether the reply to an order says that it went through or is being worked on. */
export function wasTaken(provider: string, reply: { http: number; body: unknown }): boolean {
  if (reply.http < 200 || reply.http > 299) return false;
  return ["delivered", "working"].includes(verdictOf(provider, layersOf(reply.body)));
}

/** The provider's own id for an order, out of its reply to it. */
export const refIn = (provider: string, body: unknown): string | undefined =>
  provider === "clubkonnect" ? valuesOf(layersOf(body), /^order_?(?:id|no)$/i)[0] : undefined;

export function readAnswer(
  provider: string,
  reply: { http: number; body: unknown },
  asked: Asked
): OrderAnswer {
  const layers = layersOf(reply.body);
  const said =
    [`HTTP ${reply.http}`, ...valuesOf(layers, /^(?:code|status_?code|status|response_description|api_response|remark|message|detail)$/i)]
      .join(" · ")
      .slice(0, 200);
  const none: OrderAnswer = { verdict: "no_answer", said };
  if (reply.http < 200 || reply.http > 299 || layers.length === 0) return none;

  const numbers = numbersIn(layers, asked.service);
  const forUs = numbers.some((number) => isNumber(number, asked.recipient));
  if (numbers.length > 0 && !forUs) return none;

  const verdict = verdictOf(provider, layers, asked.ref);
  const refs = valuesOf(layers, REF_FIELDS);
  const ours = forUs || refs.includes(asked.key);
  // A site's "failed" may be about our question (a refused key), unless it names the order.
  const named = ours || HAS_CODES.has(provider) || refs.includes(bareRef(asked.ref));
  if (verdict === "failed" && !named) return none;
  if (verdict !== "delivered") return { verdict, said, ours };

  const token =
    asked.service === "ELECTRICITY" ? valuesOf(layers, TOKEN_FIELDS)[0]
    : asked.service === "EXAM_PIN" ? pinsIn(layers)
    : undefined;
  return { verdict, said, ours, token, cost: naira(layers) };
}

function rowsOf(body: unknown, service: TxService) {
  const list = Array.isArray(body)
    ? body
    : isFields(body)
      ? [body.results, body.data, body.transactions, body.orders].find(Array.isArray) ?? []
      : [];
  return list.filter(isFields).map((row) => {
    const id = valuesOf([row], /^id$/i)[0] ?? "";
    return { row, id, at: id ? Number(id) : NaN, numbers: numbersIn([row], service) };
  });
}
type Row = ReturnType<typeof rowsOf>[number];

const isFor = (row: Row, recipient: string | null) =>
  row.numbers.some((number) => isNumber(number, recipient));

/** What a list shows for our number. Any of these can be another order of ours. */
export const idsFor = (body: unknown, asked: Asked): string[] =>
  rowsOf(body, asked.service)
    .filter((row) => row.id && isFor(row, asked.recipient))
    .map((row) => alrahuzRef(asked.service, row.id));

/** An order of ours that the provider has given an id. */
export type Listed = { id: string; recipient: string | null };

/**
 * Looks an order up in the provider's list of everything we sent. Without an id to go by,
 * `before` and `after` are our nearest orders well before and well after it, `taken` the ids
 * that belong to other orders, and `rivals` the orders to the same number since `before`
 * that have no id yet either, made earlier or later than this one.
 *
 * "not_found" ends in a refund, so the list has to prove itself first: it must show the
 * order before this one, with the right number on it, and reach past the moment of this one.
 */
export function findInList(
  body: unknown,
  asked: Asked,
  near: {
    before?: Listed;
    after?: Listed;
    taken: Set<string>;
    rivals: { earlier: number; later: number };
  }
): OrderAnswer {
  const rows = rowsOf(body, asked.service);
  const none = (said: string): OrderAnswer => ({ verdict: "no_answer", said });
  const read = ({ row, id }: Row): OrderAnswer => ({
    ...readAnswer("", { http: 200, body: row }, asked),
    providerRef: alrahuzRef(asked.service, id),
  });

  const marked = rows.filter(({ row }) => valuesOf([row], REF_FIELDS).includes(asked.key));
  if (marked.length > 0) return marked.length === 1 ? read(marked[0]) : none("listed twice");
  const shown = (order?: Listed) =>
    rows.find((row) => order && row.id === bareRef(order.id) && isFor(row, order.recipient));
  if (asked.ref) {
    const row = shown({ id: asked.ref, recipient: asked.recipient });
    return row ? read(row) : none("the list does not show this order");
  }

  if (rows.some((row) => Number.isNaN(row.at) || row.numbers.length === 0)) return none("cannot read the list");
  const start = shown(near.before);
  if (!start) return none("the list does not show our earlier order");

  const fits = rows
    .filter((row) => row.at > start.at && isFor(row, asked.recipient) && !near.taken.has(alrahuzRef(asked.service, row.id)))
    .sort((a, b) => a.at - b.at);
  if (fits.length === 0) {
    const newestFirst = rows[0].at > rows[rows.length - 1].at;
    return newestFirst || shown(near.after)
      ? { verdict: "not_found", said: "not in the list" }
      : none("the list may be incomplete");
  }
  // Ids are given in the order things arrive, so each waiting order has its own row or none is certain.
  const { earlier, later } = near.rivals;
  const row = fits.length === earlier + 1 + later ? fits[earlier] : undefined;
  if (!row) return none("cannot tell which listed order is this one");
  const [field, wanted] = asked.service === "DATA" ? [/^(?:data)?plan(?:_id)?$/i, asked.plan] : [/^amount$/i, asked.value];
  // Some lists show a plan by its name, which says nothing about its number.
  const gap = Math.abs(toNumber(valuesOf([row.row], field)[0]) - Number(wanted));
  const other = gap > 0;
  const newer = near.after && row.at >= Number(bareRef(near.after.id));
  return other || newer ? none("the listed order is a different one") : read(row);
}
