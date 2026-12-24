"use client";

/** The price page's data: loading, the typed prices, saving, switching and checking. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { changesIn, newDraft, type Change, type Drafts } from "@/components/admin/pricing/drafts";
import { count, fullName } from "@/components/admin/pricing/words";
import type { Price, PriceIssue, PriceItem, PricingPage } from "@/lib/pricing/rules";

type SavedChange = Price & { id: string; was: Price };

/** A save as it was sent, so "Save anyway" sends the same prices. */
type Sent = { changes: SavedChange[]; drafts: Drafts };

type Answer = {
  ok: boolean;
  /** Null when DataGrid could not be reached. */
  data: (PricingPage & { error?: string; code?: string; page?: PricingPage; issues?: { id: string; message: string }[] }) | null;
};

const OFFLINE = "Could not reach DataGrid. Check your connection and try again.";
const STALE_AFTER_MS = 10 * 60 * 1000;

async function call(url: string, method: "GET" | "PATCH" | "POST", body?: unknown): Promise<Answer> {
  try {
    const res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    return { ok: res.ok, data: await res.json().catch(() => null) };
  } catch {
    return { ok: false, data: null };
  }
}

const problem = (answer: Answer) =>
  answer.data?.error ?? (answer.data ? "That did not work. Try again." : OFFLINE);

export type Confirm = { rows: { id: string; name: string; message: string }[]; sent: Sent };

export function usePricing() {
  const [page, setPage] = useState<PricingPage | null>(null);
  /** When `page` arrived. */
  const [now, setNow] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [drafts, setDrafts] = useState<Drafts>({});
  const [flips, setFlips] = useState<Record<string, { on: boolean; turn: number }>>({});
  const [refused, setRefused] = useState<Record<string, PriceIssue>>({});
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);

  const receive = useCallback((next: PricingPage) => {
    setPage(next);
    setNow(Date.now());
  }, []);

  // Writes go one at a time, so an older answer never replaces a newer one.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const inTurn = useCallback(<T,>(work: () => Promise<T>): Promise<T> => {
    const next = queue.current.then(work);
    queue.current = next.catch(() => {});
    return next;
  }, []);

  const reload = useCallback(async () => {
    const answer = await call("/api/admin/pricing", "GET");
    if (answer.ok && answer.data) receive(answer.data);
    return answer;
  }, [receive]);

  const check = useCallback(async () => {
    setChecking(true);
    setError(null);
    const answer = await call("/api/admin/pricing/refresh", "POST");
    // Read again in turn: a switch or save may have happened while the providers answered.
    if (answer.ok) await inTurn(reload);
    else setError("Provider prices could not be checked. Try again.");
    setChecking(false);
  }, [inTurn, reload]);

  const autoChecked = useRef(false);
  const load = useCallback(async () => {
    setLoadFailed(false);
    const answer = await reload();
    if (!answer.ok || !answer.data) return setLoadFailed(true);
    const { connected, checkedAt } = answer.data.prices;
    const old = !checkedAt || Date.now() - Date.parse(checkedAt) > STALE_AFTER_MS;
    if (connected && old && !autoChecked.current) {
      autoChecked.current = true;
      void check();
    }
  }, [reload, check]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => void load());
    return () => cancelAnimationFrame(frame);
  }, [load]);

  useEffect(() => {
    if (!success) return;
    const timer = window.setTimeout(() => setSuccess(null), 6000);
    return () => window.clearTimeout(timer);
  }, [success]);

  /** The server's page with the switches still on their way applied. */
  const shown = useMemo<PricingPage | null>(() => {
    if (!page) return null;
    const on = (id: string, saved: boolean) => flips[id]?.on ?? saved;
    return {
      ...page,
      services: Object.fromEntries(
        Object.entries(page.services).map(([code, saved]) => [code, on(`service:${code}`, saved)])
      ) as PricingPage["services"],
      groups: page.groups.map((g) => ({ ...g, on: on(g.id, g.on) })),
      items: page.items.map((i) => ({ ...i, on: on(i.id, i.on) })),
    };
  }, [page, flips]);

  const changes = useMemo<Change[]>(
    () =>
      changesIn(shown?.items ?? [], drafts).map((change) => {
        const said = refused[change.item.id];
        return said && change.issue?.level !== "stop" ? { ...change, issue: said } : change;
      }),
    [shown, drafts, refused]
  );

  const dirty = changes.length > 0;
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const forget = useCallback((id: string) => {
    setRefused((all) => {
      if (!all[id]) return all;
      const rest = { ...all };
      delete rest[id];
      return rest;
    });
  }, []);

  const type = useCallback(
    (item: PriceItem, field: keyof Price, value: string) => {
      forget(item.id);
      // The rows say what is wrong; the message at the top would only cover them.
      setError(null);
      setDrafts((all) => ({ ...all, [item.id]: { ...(all[item.id] ?? newDraft(item)), [field]: value } }));
    },
    [forget]
  );

  /** Drops a draft that would change nothing. On leaving a field, never while typing. */
  const tidy = useCallback((item: PriceItem) => {
    setDrafts((all) => {
      if (!all[item.id] || changesIn([item], all).length > 0) return all;
      const rest = { ...all };
      delete rest[item.id];
      return rest;
    });
  }, []);

  /** Puts worked-out prices into the fields. A side that was not adjusted keeps what was typed. */
  const fill = useCallback(
    (rows: { item: PriceItem; next: Price }[], sides: { customer: boolean; reseller: boolean }) => {
      setRefused({});
      setDrafts((all) => {
        const out = { ...all };
        for (const { item, next } of rows) {
          const draft = newDraft(item, next);
          const typed = all[item.id];
          if (typed && !sides.customer) draft.customer = typed.customer;
          if (typed && !sides.reseller) draft.reseller = typed.reseller;
          if (changesIn([item], { [item.id]: draft }).length > 0) out[item.id] = draft;
          else delete out[item.id];
        }
        return out;
      });
    },
    []
  );

  const discard = useCallback(() => {
    setDrafts({});
    setRefused({});
    setError(null);
  }, []);

  async function send(sent: Sent, confirmed = false) {
    if (!page) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    const answer = await inTurn(async () => {
      const result = await call("/api/admin/pricing", "PATCH", {
        changes: sent.changes,
        ...(confirmed ? { confirmed: true } : null),
      });
      if (result.ok && result.data) receive(result.data);
      return result;
    });
    setSaving(false);
    const { data } = answer;

    if (answer.ok && data) {
      setRefused({});
      setDrafts((all) => {
        const out = { ...all };
        for (const { id, customer, reseller } of sent.changes) {
          const typed = out[id];
          const then = sent.drafts[id];
          if (!typed || !then) continue;
          if (typed.customer === then.customer && typed.reseller === then.reseller) delete out[id];
          // Typed again during the save: it now starts from what was just saved.
          else out[id] = { ...typed, from: { customer, reseller } };
        }
        return out;
      });
      setSuccess(`${count(sent.changes.length, ["price", "prices"])} saved.`);
      return;
    }
    if (data?.code === "CONFIRM") {
      const rows = (data.issues ?? []).map(({ id, message }) => {
        const item = page.items.find((i) => i.id === id);
        return { id, message, name: item ? fullName(page, item) : id };
      });
      setConfirm({ rows, sent });
      return;
    }
    if (data?.code === "STALE" && data.page) receive(data.page);
    else if (data?.issues) {
      setRefused(
        Object.fromEntries(data.issues.map((i) => [i.id, { level: "stop", message: i.message }]))
      );
    }
    setError(problem(answer));
  }

  function save() {
    const rows = changes.flatMap(({ item, next }) =>
      next
        ? [{ id: item.id, ...next, was: { customer: item.customer, reseller: item.reseller } }]
        : []
    );
    if (rows.length === 0 || saving) return;
    void send({
      changes: rows,
      drafts: Object.fromEntries(rows.map(({ id }) => [id, drafts[id]!])),
    });
  }

  const turns = useRef(0);
  async function flip(id: string, on: boolean) {
    const turn = ++turns.current;
    setError(null);
    setSuccess(null);
    setFlips((all) => ({ ...all, [id]: { on, turn } }));
    await inTurn(async () => {
      const answer = await call("/api/admin/pricing/switch", "POST", { id, on });
      if (answer.ok && answer.data) receive(answer.data);
      else setError(problem(answer));
      // A later tap on the same switch keeps showing until its own answer.
      setFlips((all) => {
        if (all[id]?.turn !== turn) return all;
        const rest = { ...all };
        delete rest[id];
        return rest;
      });
    });
  }

  return {
    page: shown,
    now,
    loadFailed,
    load,
    drafts,
    changes,
    type,
    tidy,
    fill,
    discard,
    save,
    saving,
    confirm,
    saveAnyway: (sent: Sent) => void send(sent, true),
    closeConfirm: () => setConfirm(null),
    flip: (id: string, on: boolean) => void flip(id, on),
    check: () => void check(),
    checking,
    error,
    success,
  };
}
