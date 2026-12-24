import { AsyncLocalStorage } from "node:async_hooks";
import { leftOpen, refIn, wasTaken } from "./order-answer";

/**
 * How the provider engines talk to providers. Two mistakes cost money: buying again when
 * an order may have gone through, and holding a customer's money for one that never left.
 * The engines wait on an error that says "timeout" and move on to the next provider on
 * any other, so this decides which of the two they get to see.
 */

export type OrderNote = {
  /**
   * The last order that left, what to ask for it by if the provider gave no id, and whether
   * the provider said yes to it.
   */
  sent?: { provider: string; ref?: string; taken?: boolean };
  /** The last reply to a question, exactly as it came. */
  reply?: { http: number; body: unknown };
  /** Give up on a question sooner than an order would. */
  timeoutMs?: number;
};

const notes = new AsyncLocalStorage<OrderNote>();
/** Runs an engine call and writes down in `note` what went over the line. */
export const withNote = <T>(note: OrderNote, run: () => Promise<T>): Promise<T> => notes.run(note, run);

const MSORG_ORDER = /^POST \/api\/(?:data|topup|billpayment|cablesub|epin)\/?$/;
/** Method and address of an order at each provider. Everything else is a question. */
const ORDERS: Record<string, RegExp> = {
  alrahuz: MSORG_ORDER,
  gladtidings: MSORG_ORDER,
  semz: MSORG_ORDER,
  gsubz: /^POST \/api\/pay\/?$/,
  peyflex: /^POST \/api\/data\/purchase\/?$/,
  easyaccess: /^POST \/buydata\/?$/,
  datagifting: /^GET \/web\/api\/data\.php$/,
  vtpass: /^POST \/pay\/?$/,
  clubkonnect: /^GET \/API(?:Airtime|Electricity|CableTV)V1\.asp$/i,
};

/** Errors from before anything was sent: no such address, nobody there, no secure line. */
const NEVER_SENT =
  /^(?:ECONNREFUSED|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH|UND_ERR_CONNECT_TIMEOUT|CERT_|ERR_TLS|DEPTH_ZERO|SELF_SIGNED|UNABLE_TO_)/;

function neverSent(error: unknown): boolean {
  for (let e = error as { code?: string; syscall?: string; cause?: unknown } | undefined; e; e = e.cause as typeof e) {
    if (NEVER_SENT.test(e.code ?? "") || e.syscall === "connect" || e.syscall === "getaddrinfo") return true;
  }
  return false;
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** `bases` are the addresses of the providers an engine was set up with. */
export function orderFetch(bases: Record<string, string | undefined>): typeof fetch {
  const sites = Object.entries(bases)
    .flatMap(([provider, base]) => (base ? [{ provider, base: base.replace(/\/+$/, "") }] : []))
    .sort((a, b) => b.base.length - a.base.length);

  return async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    const note = notes.getStore() ?? {};
    const site = sites.find(({ base }) => url.startsWith(`${base}/`));
    const [path, query] = site ? url.slice(site.base.length).split("?") : ["", ""];
    const isOrder = Boolean(site && ORDERS[site.provider]?.test(`${init?.method ?? "GET"} ${path}`));
    const limits = [init?.signal, !isOrder && note.timeoutMs ? AbortSignal.timeout(note.timeoutMs) : null];

    // Whatever went wrong on our side since then: one purchase never buys twice.
    if (isOrder && note.sent?.taken) throw new Error("timeout: a provider has already taken this order");
    if (isOrder) note.sent = { provider: site!.provider, ref: sentRef(site!.provider, query, init?.body) };
    let http: number;
    let text: string;
    let type: string | null;
    try {
      const res = await fetch(input, { ...init, signal: AbortSignal.any(limits.filter((limit) => limit != null)) });
      http = res.status;
      type = res.headers.get("content-type");
      text = await res.text();
    } catch (error) {
      if (!isOrder) throw error;
      if (neverSent(error)) {
        note.sent = undefined;
        throw new Error("The provider could not be reached.", { cause: error });
      }
      throw new Error("timeout: the order was sent, but no reply came back", { cause: error });
    }

    const body = parse(text);
    if (!isOrder) note.reply = { http, body };
    else if (leftOpen(site!.provider, { http, body })) {
      note.sent = { provider: site!.provider, ref: refIn(site!.provider, body) ?? note.sent?.ref };
      throw new Error("timeout: the reply does not say whether the order went through");
    } else {
      note.sent = { ...note.sent!, taken: wasTaken(site!.provider, { http, body }) };
    }
    return new Response([204, 205, 304].includes(http) ? null : text, {
      status: http,
      headers: type ? { "content-type": type } : undefined,
    });
  };
}

/** The reference inside an order that the provider can be asked about later. */
function sentRef(provider: string, query: string | undefined, body: unknown): string | undefined {
  if (typeof body !== "string") return undefined;
  if (provider === "vtpass") return (parse(body) as { request_id?: string }).request_id;
  if (provider === "gsubz") return new URLSearchParams(body).get("requestID") ?? undefined;
  return undefined;
}
