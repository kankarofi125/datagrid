"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/Button";
import { StatusBadge, formatServiceLabel } from "@/components/ui/StatusBadge";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";
import { formatNigeriaDateTime } from "@/lib/time";

type TabKey = "overview" | "transactions" | "accounts" | "balance";

type UserDetailPayload = {
  user: {
    id: string;
    name: string | null;
    phone: string;
    phoneE164: string;
    email: string | null;
    username: string | null;
    role: string;
    isActive: boolean;
    kycTier: string;
    kycStatus: string;
    referralCode: string;
    referredBy: {
      id: string;
      name: string | null;
      phoneLocal: string;
    } | null;
    hasPin: boolean;
    totpEnabled: boolean;
    googleLinked: boolean;
    lifetimeVolume: number;
    lastLoginAt: string | null;
    createdAt: string;
    counts: {
      transactions: number;
      disputes: number;
      referrals: number;
      beneficiaries: number;
      apiKeys: number;
    };
  };
  wallets: {
    mainBalance: number;
    commissionBalance: number;
    totalDeposited: number;
    depositCount: number;
    totalSpent: number;
    vtuOrderCount: number;
    totalProfit: number | null;
    statusCounts: Record<string, number>;
    ledger: Array<{
      id: string;
      direction: string;
      amount: number;
      balanceAfter: number;
      memo: string | null;
      createdAt: string;
    }>;
  };
  virtualAccounts: Array<{
    id: string;
    provider: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
    providerRef: string | null;
    isActive: boolean;
    createdAt: string;
  }>;
  kycDocuments: Array<{
    id: string;
    tier: string;
    docType: string;
    status: string;
    masked: string | null;
    provider: string | null;
    reviewNote: string | null;
    createdAt: string;
  }>;
  transactions: Array<{
    id: string;
    orderRef: string;
    service: string;
    status: string;
    amount: number;
    cost: number | null;
    profit: number | null;
    recipient: string | null;
    networkCode: string | null;
    planLabel: string | null;
    wholesaler: string | null;
    failureReason: string | null;
    createdAt: string;
    deliveredAt: string | null;
  }>;
};

const TABS: readonly { key: TabKey; label: string }[] = [
  { key: "overview", label: "Basic Details" },
  { key: "transactions", label: "Transactions" },
  { key: "accounts", label: "Account Details" },
  { key: "balance", label: "Balance & Ledger" },
];

const TAB_INDEX: Record<TabKey, number> = {
  overview: 0,
  transactions: 1,
  accounts: 2,
  balance: 3,
};

function userInitials(name: string | null, phone: string): string {
  if (name && name.trim()) {
    return (
      name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() || "")
        .join("") || "DG"
    );
  }
  return phone.slice(-2) || "DG";
}

interface AdminUserDetailModalProps {
  userId: string | null;
  onClose: () => void;
  onMutateUser: (id: string, patch: Record<string, unknown>) => Promise<void>;
  mutating?: boolean;
}

export function AdminUserDetailModal(props: AdminUserDetailModalProps) {
  if (!props.userId) return null;
  return (
    <AdminUserDetailDialog
      key={props.userId}
      userId={props.userId}
      onClose={props.onClose}
      onMutateUser={props.onMutateUser}
      mutating={props.mutating}
    />
  );
}

function AdminUserDetailDialog({
  userId,
  onClose,
  onMutateUser,
  mutating = false,
}: Omit<AdminUserDetailModalProps, "userId"> & { userId: string }) {
  const titleId = useId();
  const tabBaseId = useId();
  const reduced = useReducedMotion();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closingRef = useRef(false);
  const tabRefs = useRef<Record<TabKey, HTMLButtonElement | null>>({
    overview: null,
    transactions: null,
    accounts: null,
    balance: null,
  });

  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [tabDirection, setTabDirection] = useState<1 | -1>(1);
  const [txFilter, setTxFilter] = useState<
    "ALL" | "DELIVERED" | "PENDING" | "FAILED" | "WALLET_FUND"
  >("ALL");
  const [data, setData] = useState<UserDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  function selectTab(next: TabKey) {
    if (next === activeTab) return;
    setTabDirection(TAB_INDEX[next] > TAB_INDEX[activeTab] ? 1 : -1);
    setActiveTab(next);
  }

  /** Smoothly animate the native <dialog> exit before calling .close() and unmounting. */
  async function requestAnimatedClose() {
    const dialog = dialogRef.current;
    if (!dialog || !dialog.open || closingRef.current) return;
    closingRef.current = true;
    dialog.setAttribute("data-closing", "");

    const animations =
      typeof dialog.getAnimations === "function"
        ? dialog.getAnimations({ subtree: false })
        : [];
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((r) => window.setTimeout(r, 320)),
      ]);
    } else if (!reduced) {
      await new Promise((r) => window.setTimeout(r, 220));
    }

    if (dialog.open) {
      dialog.removeAttribute("data-closing");
      dialog.close();
    }
    closingRef.current = false;
  }

  async function reloadDetail() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || `Could not load user (HTTP ${res.status})`);
        setData(null);
        return;
      }
      setData(json as UserDetailPayload);
    } catch {
      setError("Network error while loading user details.");
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  // Open native <dialog> top-layer modal, wire animated Esc/light-dismiss exit
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      dialog.removeAttribute("data-closing");
      onCloseRef.current();
    };

    const handleCancel = (e: Event) => {
      e.preventDefault();
      void requestAnimatedClose();
    };

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e) && dialog.open) {
        void requestAnimatedClose();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("close", handleClose);
    dialog.addEventListener("cancel", handleCancel);
    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);

    if (!dialog.open) {
      dialog.showModal();
    }

    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("cancel", handleCancel);
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
      if (dialog.open) {
        dialog.removeAttribute("data-closing");
        dialog.close();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fetch customer dossier on mount
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (controller.signal.aborted) return;
        if (!res.ok) {
          setError(json.error || `Could not load user (HTTP ${res.status})`);
          setData(null);
          return;
        }
        setData(json as UserDetailPayload);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setError("Network error while loading user details.");
        setData(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [userId]);

  const filteredTransactions = useMemo(() => {
    const rows = data?.transactions || [];
    if (txFilter === "ALL") return rows;
    if (txFilter === "WALLET_FUND") {
      return rows.filter((t) => t.service === "WALLET_FUND");
    }
    if (txFilter === "PENDING") {
      return rows.filter(
        (t) => t.status === "PENDING" || t.status === "PROCESSING"
      );
    }
    if (txFilter === "FAILED") {
      return rows.filter(
        (t) =>
          t.status === "FAILED" ||
          t.status === "REFUNDED" ||
          t.status === "CANCELLED"
      );
    }
    return rows.filter((t) => t.status === txFilter);
  }, [data, txFilter]);

  function handleTabKeyDown(e: React.KeyboardEvent, idx: number) {
    let nextIdx = idx;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % TABS.length;
    else if (e.key === "ArrowLeft")
      nextIdx = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = TABS.length - 1;
    else return;

    e.preventDefault();
    const nextTab = TABS[nextIdx]!;
    selectTab(nextTab.key);
    const el = tabRefs.current[nextTab.key];
    el?.focus();
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  async function copyText(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      /* ignore */
    }
  }

  async function runAction(patch: Record<string, unknown>) {
    await onMutateUser(userId, patch);
    await reloadDetail();
  }

  const u = data?.user;
  const w = data?.wallets;

  const panelVariants = {
    enter: (dir: 1 | -1) => ({
      opacity: 0,
      x: reduced ? 0 : dir * 18,
    }),
    center: {
      opacity: 1,
      x: 0,
    },
    exit: (dir: 1 | -1) => ({
      opacity: 0,
      x: reduced ? 0 : dir * -18,
    }),
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="modal-animated m-auto h-[min(86dvh,720px)] w-[min(95vw,52rem)] flex-col overflow-hidden rounded-[24px] border border-ink/12 bg-[#f5f4ef] p-0 text-ink shadow-[0_32px_90px_-24px_rgba(4,24,16,0.45)] open:flex"
    >
      {/* ── Fixed-Height Header (prevents any vertical layout jump between loading & tabs) ── */}
      <header className="shrink-0 border-b border-ink/[0.08] bg-white px-4 pb-0 pt-4 sm:px-6 sm:pt-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="font-mono-num grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#12553c] to-[#072d20] text-xs font-bold text-[#86efac] shadow-xs">
              {u ? userInitials(u.name, u.phone) : "DG"}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1
                  id={titleId}
                  className="truncate text-base font-bold tracking-[-0.02em] text-ink sm:text-lg"
                >
                  {u
                    ? u.name || u.phone
                    : loading
                      ? "Loading user…"
                      : "Customer Dossier"}
                </h1>
                {u ? (
                  <>
                    <StatusBadge
                      status={u.isActive ? "ACTIVE" : "SUSPENDED"}
                      size="xs"
                    />
                    <span className="font-mono-num rounded-md border border-ink/10 bg-[#f5f4ef] px-1.5 py-0.5 text-[10px] font-semibold text-ink/70">
                      {u.role}
                    </span>
                  </>
                ) : null}
              </div>
              <p className="font-mono-num mt-0.5 truncate text-[11px] text-ink/55">
                {u
                  ? `${u.phone}${u.email ? ` · ${u.email}` : ""} · KYC ${u.kycTier}`
                  : "Inspect profile, balances, bank accounts, and orders"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void requestAnimatedClose()}
            aria-label="Close user details"
            className="pressable grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-ink/10 bg-[#f5f4ef] text-lg leading-none text-ink/65 transition hover:bg-ink/[0.08] hover:text-ink"
          >
            ×
          </button>
        </div>

        {/* Fixed-Height Top Balance Strip (reserved slot during load so modal header stays rock-solid) */}
        <div className="mt-3.5 grid h-[60px] grid-cols-3 items-center gap-2 rounded-2xl border border-ink/[0.07] bg-[#f8f7f3] px-3 sm:h-[66px] sm:gap-3 sm:px-3.5">
          {w && u ? (
            <>
              <div className="min-w-0">
                <p className="font-mono-num text-[9.5px] font-semibold uppercase tracking-wider text-ink/48">
                  Main Balance
                </p>
                <p className="font-num mt-0.5 truncate text-base font-bold tracking-[-0.03em] text-green sm:text-lg">
                  {formatNaira(w.mainBalance, { compact: true })}
                </p>
              </div>
              <div className="min-w-0 border-l border-ink/[0.07] pl-2.5 sm:pl-3">
                <p className="font-mono-num text-[9.5px] font-semibold uppercase tracking-wider text-ink/48">
                  Commission
                </p>
                <p className="font-num mt-0.5 truncate text-base font-bold tracking-[-0.03em] text-ink sm:text-lg">
                  {formatNaira(w.commissionBalance, { compact: true })}
                </p>
              </div>
              <div className="min-w-0 border-l border-ink/[0.07] pl-2.5 sm:pl-3">
                <p className="font-mono-num text-[9.5px] font-semibold uppercase tracking-wider text-ink/48">
                  Lifetime Vol
                </p>
                <p className="font-num mt-0.5 truncate text-base font-bold tracking-[-0.03em] text-ink sm:text-lg">
                  {formatNaira(u.lifetimeVolume, { compact: true })}
                </p>
              </div>
            </>
          ) : (
            Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className={cn(
                  "min-w-0 space-y-1.5",
                  idx > 0 && "border-l border-ink/[0.07] pl-2.5 sm:pl-3"
                )}
              >
                <div className="h-2.5 w-16 animate-pulse rounded bg-ink/10" />
                <div className="h-5 w-20 animate-pulse rounded bg-ink/12" />
              </div>
            ))
          )}
        </div>

        {/* Single-Row Scrollable Accessible Tablist with Gliding Active Indicator */}
        <div
          role="tablist"
          aria-label="Customer information tabs"
          className="no-scrollbar -mx-4 mt-3 flex flex-nowrap gap-1 overflow-x-auto px-4 sm:-mx-6 sm:px-6"
        >
          {TABS.map((tab, idx) => {
            const selected = activeTab === tab.key;
            const countBadge =
              tab.key === "transactions" && data
                ? data.transactions.length
                : tab.key === "accounts" && data
                  ? data.virtualAccounts.length
                  : null;
            return (
              <button
                key={tab.key}
                ref={(el) => {
                  tabRefs.current[tab.key] = el;
                }}
                id={`${tabBaseId}-${tab.key}`}
                type="button"
                role="tab"
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => selectTab(tab.key)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={cn(
                  "relative flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap px-3.5 py-2 text-xs font-semibold transition-colors sm:text-[13px]",
                  selected ? "text-[#072d20]" : "text-ink/52 hover:text-ink"
                )}
              >
                <span>{tab.label}</span>
                {countBadge !== null ? (
                  <span
                    className={cn(
                      "font-mono-num rounded-full px-1.5 py-px text-[10px] transition-colors",
                      selected
                        ? "bg-green/12 text-green"
                        : "bg-ink/[0.06] text-ink/50"
                    )}
                  >
                    {countBadge}
                  </span>
                ) : null}
                {selected ? (
                  <motion.span
                    layoutId={`${tabBaseId}-indicator`}
                    transition={
                      reduced
                        ? { duration: 0.05 }
                        : { type: "spring", stiffness: 460, damping: 36 }
                    }
                    className="absolute inset-x-1 bottom-0 h-[3px] rounded-t-full bg-[#168653]"
                    aria-hidden
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </header>

      {/* ── Fixed-Frame Tab Viewport (constant height across every single tab) ── */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        {loading && !data ? (
          <div
            className="h-full space-y-3.5 overflow-y-auto p-4 sm:p-6"
            aria-busy="true"
          >
            <div className="h-44 animate-pulse rounded-2xl bg-ink/[0.06]" />
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-16 animate-pulse rounded-xl bg-ink/[0.06]"
                />
              ))}
            </div>
            <div className="h-24 animate-pulse rounded-2xl bg-ink/[0.06]" />
          </div>
        ) : error ? (
          <div className="flex h-full items-center justify-center p-6">
            <div className="w-full max-w-sm rounded-2xl border border-danger/25 bg-white p-6 text-center">
              <p className="text-sm font-semibold text-danger">{error}</p>
              <Button
                size="sm"
                className="mt-3.5"
                onClick={() => void reloadDetail()}
              >
                Retry
              </Button>
            </div>
          </div>
        ) : data && u && w ? (
          <AnimatePresence mode="wait" initial={false} custom={tabDirection}>
            <motion.div
              key={activeTab}
              role="tabpanel"
              aria-labelledby={`${tabBaseId}-${activeTab}`}
              custom={tabDirection}
              variants={panelVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{
                duration: reduced ? 0.08 : 0.2,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="flex h-full flex-col overflow-hidden"
            >
              {/* TAB 1: BASIC DETAILS */}
              {activeTab === "overview" ? (
                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
                  <section className="rounded-2xl border border-ink/[0.08] bg-white p-4 sm:p-5">
                    <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/50">
                      Identity &amp; Profile
                    </p>
                    <dl className="mt-3 grid grid-cols-1 gap-x-5 gap-y-3 text-xs sm:grid-cols-2 sm:text-[13px]">
                      <InfoItem label="Full Name" value={u.name || "Not set"} />
                      <InfoItem label="Phone" value={u.phone} mono />
                      <InfoItem label="Email" value={u.email || "Not set"} />
                      <InfoItem
                        label="Referral Code"
                        value={u.referralCode}
                        mono
                      />
                      <InfoItem
                        label="KYC Tier / Status"
                        value={`${u.kycTier} · ${u.kycStatus}`}
                        mono
                      />
                      <InfoItem
                        label="Referred By"
                        value={
                          u.referredBy
                            ? `${u.referredBy.name || "User"} (${u.referredBy.phoneLocal})`
                            : "Direct signup"
                        }
                      />
                      <InfoItem
                        label="Joined"
                        value={formatNigeriaDateTime(u.createdAt)}
                        mono
                      />
                      <InfoItem
                        label="Last Sign-In"
                        value={
                          u.lastLoginAt
                            ? formatNigeriaDateTime(u.lastLoginAt)
                            : "Never recorded"
                        }
                        mono
                      />
                    </dl>

                    <div className="mt-4 flex flex-wrap gap-1.5 border-t border-ink/[0.07] pt-3">
                      <SecurityChip label="Transaction PIN" active={u.hasPin} />
                      <SecurityChip label="Email 2FA" active={u.totpEnabled} />
                      <SecurityChip
                        label="Google Linked"
                        active={u.googleLinked}
                      />
                    </div>
                  </section>

                  <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <MiniCount label="Orders" value={u.counts.transactions} />
                    <MiniCount label="Referrals" value={u.counts.referrals} />
                    <MiniCount label="Disputes" value={u.counts.disputes} />
                    <MiniCount label="API Keys" value={u.counts.apiKeys} />
                  </section>

                  <section className="rounded-2xl border border-ink/[0.08] bg-white p-4 sm:p-5">
                    <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/50">
                      Quick Staff Actions
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={mutating}
                        onClick={() =>
                          void runAction({
                            role: u.role === "AGENT" ? "USER" : "AGENT",
                          })
                        }
                      >
                        {u.role === "AGENT"
                          ? "Demote to User"
                          : "Promote to Agent"}
                      </Button>
                      <Button
                        size="sm"
                        variant={u.isActive ? "danger" : "primary"}
                        disabled={mutating}
                        onClick={() => void runAction({ isActive: !u.isActive })}
                      >
                        {u.isActive ? "Suspend Account" : "Reactivate Account"}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={mutating}
                        onClick={() =>
                          void runAction({ kycStatus: "APPROVED", kycTier: "T1" })
                        }
                      >
                        Approve KYC T1
                      </Button>
                      <Link
                        href={`/admin/wallets?phone=${encodeURIComponent(u.phone)}`}
                        onClick={() => void requestAnimatedClose()}
                        className="inline-flex min-h-9 items-center rounded-xl border border-green/25 bg-green/[0.08] px-3 text-xs font-semibold text-green transition hover:bg-green/15"
                      >
                        Credit Wallet →
                      </Link>
                    </div>
                  </section>
                </div>
              ) : null}

              {/* TAB 2: FULL-HEIGHT SCROLLABLE TRANSACTIONS */}
              {activeTab === "transactions" ? (
                <div className="flex h-full flex-col overflow-hidden p-4 sm:p-6">
                  <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2">
                    <div className="no-scrollbar flex max-w-full flex-nowrap gap-1 overflow-x-auto">
                      {(
                        [
                          ["ALL", "All"],
                          ["DELIVERED", "Delivered"],
                          ["WALLET_FUND", "Deposits"],
                          ["PENDING", "Pending"],
                          ["FAILED", "Failed"],
                        ] as const
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={txFilter === key}
                          onClick={() => setTxFilter(key)}
                          className={cn(
                            "font-mono-num min-h-8 shrink-0 rounded-full px-3 text-[11px] font-semibold transition",
                            txFilter === key
                              ? "bg-[#072d20] text-white"
                              : "border border-ink/[0.08] bg-white text-ink/60 hover:text-ink"
                          )}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <span className="font-mono-num text-[11px] text-ink/52">
                      Showing {filteredTransactions.length} of{" "}
                      {data.transactions.length}
                    </span>
                  </div>

                  <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-2xl border border-ink/[0.08] bg-white">
                    {filteredTransactions.length === 0 ? (
                      <div className="flex h-full min-h-[220px] items-center justify-center p-6 text-center text-xs text-ink/50">
                        No transactions match this filter.
                      </div>
                    ) : (
                      <ul className="divide-y divide-ink/[0.07]">
                        {filteredTransactions.map((tx) => (
                          <li key={tx.id}>
                            <Link
                              href={`/admin/transactions/${tx.orderRef}`}
                              onClick={() => void requestAnimatedClose()}
                              className="flex items-center justify-between gap-3 px-4 py-3 transition hover:bg-[#f8f7f3]"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="truncate text-[13px] font-semibold text-ink">
                                    {tx.planLabel ||
                                      formatServiceLabel(tx.service)}
                                  </span>
                                  <StatusBadge status={tx.status} size="xs" />
                                </div>
                                <p className="font-mono-num mt-0.5 truncate text-[11px] text-ink/52">
                                  {tx.orderRef}
                                  {tx.recipient ? ` · ${tx.recipient}` : ""}
                                  {tx.wholesaler
                                    ? ` · ${tx.wholesaler.toUpperCase()}`
                                    : ""}
                                </p>
                                <p className="font-mono-num text-[10.5px] text-ink/42">
                                  {formatNigeriaDateTime(tx.createdAt)}
                                </p>
                              </div>

                              <div className="shrink-0 text-right">
                                <p className="font-mono-num text-[13px] font-semibold text-ink tabular-nums">
                                  {formatNaira(tx.amount, { compact: true })}
                                </p>
                                {tx.profit !== null ? (
                                  <p
                                    className={cn(
                                      "font-mono-num mt-0.5 text-[11px] font-semibold tabular-nums",
                                      tx.profit >= 0
                                        ? "text-green"
                                        : "text-danger"
                                    )}
                                  >
                                    {tx.profit >= 0 ? "+" : "−"}
                                    {formatNaira(Math.abs(tx.profit), {
                                      compact: true,
                                    })}{" "}
                                    net
                                  </p>
                                ) : null}
                              </div>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              ) : null}

              {/* TAB 3: ACCOUNT DETAILS (VIRTUAL ACCOUNTS & KYC) */}
              {activeTab === "accounts" ? (
                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
                  <section className="rounded-2xl border border-ink/[0.08] bg-white p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/50">
                        Dedicated Virtual Bank Accounts
                      </p>
                      <span className="font-mono-num text-[11px] text-ink/48">
                        {data.virtualAccounts.length} linked
                      </span>
                    </div>

                    {data.virtualAccounts.length === 0 ? (
                      <p className="mt-3 rounded-xl border border-dashed border-ink/12 bg-[#f8f7f3] px-4 py-8 text-center text-xs text-ink/55">
                        This customer has not activated a dedicated bank account
                        yet.
                      </p>
                    ) : (
                      <ul className="mt-3 space-y-2.5">
                        {data.virtualAccounts.map((va) => {
                          const isPayrant = va.provider === "PAYRANT";
                          return (
                            <li
                              key={va.id}
                              className={cn(
                                "rounded-xl border p-3.5",
                                isPayrant && va.isActive
                                  ? "border-green/25 bg-[#f6f9f7]"
                                  : "border-ink/[0.08] bg-[#f8f7f3]"
                              )}
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono-num text-base font-bold tracking-[0.03em] text-ink tabular-nums">
                                      {va.accountNumber}
                                    </span>
                                    <span
                                      className={cn(
                                        "font-mono-num rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase",
                                        isPayrant
                                          ? "bg-green/12 text-green"
                                          : "bg-ink/[0.07] text-ink/55"
                                      )}
                                    >
                                      {va.provider}
                                    </span>
                                  </div>
                                  <p className="mt-1 text-xs font-semibold text-ink/80">
                                    {va.accountName} · {va.bankName}
                                  </p>
                                  <p className="font-mono-num mt-0.5 text-[10.5px] text-ink/50">
                                    Ref: {va.providerRef || "—"} · Created{" "}
                                    {formatNigeriaDateTime(va.createdAt)}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void copyText(
                                      `va-${va.id}`,
                                      va.accountNumber
                                    )
                                  }
                                  className="pressable min-h-8 rounded-lg border border-ink/12 bg-white px-2.5 text-[11px] font-semibold text-ink/75 transition hover:border-green/35 hover:text-green"
                                >
                                  {copiedKey === `va-${va.id}`
                                    ? "Copied ✓"
                                    : "Copy"}
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>

                  <section className="rounded-2xl border border-ink/[0.08] bg-white p-4 sm:p-5">
                    <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/50">
                      KYC Verification Records
                    </p>
                    {data.kycDocuments.length === 0 ? (
                      <p className="mt-3 text-xs text-ink/50">
                        No KYC submissions on record.
                      </p>
                    ) : (
                      <ul className="mt-3 divide-y divide-ink/[0.07]">
                        {data.kycDocuments.map((doc) => (
                          <li
                            key={doc.id}
                            className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono-num text-xs font-semibold text-ink">
                                  {doc.docType} ({doc.tier})
                                </span>
                                <StatusBadge status={doc.status} size="xs" />
                              </div>
                              <p className="font-mono-num mt-0.5 text-[11px] text-ink/52">
                                {doc.masked
                                  ? `ID: ${doc.masked}`
                                  : "Verified record"}
                                {doc.provider ? ` · ${doc.provider}` : ""}
                                {doc.reviewNote ? ` · ${doc.reviewNote}` : ""}
                              </p>
                            </div>
                            <span className="font-mono-num text-[10.5px] text-ink/48">
                              {formatNigeriaDateTime(doc.createdAt)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>
              ) : null}

              {/* TAB 4: BALANCE & FULL-HEIGHT SCROLLABLE WALLET LEDGER */}
              {activeTab === "balance" ? (
                <div className="flex h-full flex-col gap-3.5 overflow-hidden p-4 sm:p-6">
                  <div className="grid shrink-0 grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div className="rounded-2xl border border-green/20 bg-gradient-to-br from-[#104833] to-[#072d20] p-3.5 text-white">
                      <p className="font-mono-num text-[9.5px] font-semibold uppercase tracking-wider text-[#f2a63d]">
                        Main Wallet
                      </p>
                      <p className="font-num mt-1 truncate text-lg font-bold tracking-[-0.03em]">
                        {formatNaira(w.mainBalance, { compact: true })}
                      </p>
                      <p className="mt-0.5 text-[10.5px] text-white/65">
                        Spendable
                      </p>
                    </div>

                    <div className="rounded-2xl border border-ink/[0.08] bg-white p-3.5">
                      <p className="font-mono-num text-[9.5px] font-semibold uppercase tracking-wider text-ink/50">
                        Commission
                      </p>
                      <p className="font-num mt-1 truncate text-lg font-bold tracking-[-0.03em] text-ink">
                        {formatNaira(w.commissionBalance, { compact: true })}
                      </p>
                      <p className="mt-0.5 text-[10.5px] text-ink/52">
                        Referral pool
                      </p>
                    </div>

                    <div className="rounded-2xl border border-ink/[0.08] bg-white p-3.5">
                      <p className="font-mono-num text-[9.5px] font-semibold uppercase tracking-wider text-ink/50">
                        Total Deposits
                      </p>
                      <p className="font-num mt-1 truncate text-lg font-bold tracking-[-0.03em] text-green">
                        {formatNaira(w.totalDeposited, { compact: true })}
                      </p>
                      <p className="mt-0.5 text-[10.5px] text-ink/52">
                        {w.depositCount} inflows
                      </p>
                    </div>

                    <div className="rounded-2xl border border-ink/[0.08] bg-white p-3.5">
                      <p className="font-mono-num text-[9.5px] font-semibold uppercase tracking-wider text-ink/50">
                        VTU Spend
                      </p>
                      <p className="font-num mt-1 truncate text-lg font-bold tracking-[-0.03em] text-ink">
                        {formatNaira(w.totalSpent, { compact: true })}
                      </p>
                      <p className="mt-0.5 truncate text-[10.5px] text-ink/52">
                        {w.vtuOrderCount} orders
                        {w.totalProfit != null
                          ? ` · +${formatNaira(w.totalProfit, { compact: true })}`
                          : ""}
                      </p>
                    </div>
                  </div>

                  <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-ink/[0.08] bg-white">
                    <div className="flex shrink-0 items-center justify-between border-b border-ink/[0.07] px-4 py-2.5">
                      <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/52">
                        Wallet Ledger Movements
                      </p>
                      <span className="font-mono-num text-[11px] text-ink/48">
                        Latest {w.ledger.length}
                      </span>
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                      {w.ledger.length === 0 ? (
                        <div className="flex h-full min-h-[140px] items-center justify-center px-4 py-8 text-center text-xs text-ink/50">
                          No wallet ledger entries yet.
                        </div>
                      ) : (
                        <ul className="divide-y divide-ink/[0.07]">
                          {w.ledger.map((row) => {
                            const isCredit = row.direction === "CREDIT";
                            return (
                              <li
                                key={row.id}
                                className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="truncate font-semibold text-ink">
                                    {row.memo || row.direction}
                                  </p>
                                  <p className="font-mono-num mt-0.5 text-[10.5px] text-ink/48">
                                    {formatNigeriaDateTime(row.createdAt)}
                                  </p>
                                </div>
                                <div className="shrink-0 text-right">
                                  <p
                                    className={cn(
                                      "font-mono-num font-semibold tabular-nums",
                                      isCredit ? "text-green" : "text-ink"
                                    )}
                                  >
                                    {isCredit ? "+" : "−"}
                                    {formatNaira(row.amount)}
                                  </p>
                                  <p className="font-mono-num text-[10.5px] text-ink/48 tabular-nums">
                                    Bal{" "}
                                    {formatNaira(row.balanceAfter, {
                                      compact: true,
                                    })}
                                  </p>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  </section>
                </div>
              ) : null}
            </motion.div>
          </AnimatePresence>
        ) : null}
      </div>
    </dialog>
  );
}

function InfoItem({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="min-w-0">
      <dt className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-ink/48">
        {label}
      </dt>
      <dd
        className={cn(
          "mt-0.5 break-all text-[13px] font-medium text-ink",
          mono && "font-mono-num"
        )}
      >
        {value}
      </dd>
    </div>
  );
}

function SecurityChip({ label, active }: { label: string; active: boolean }) {
  return (
    <span
      className={cn(
        "font-mono-num inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold",
        active ? "bg-green/10 text-green" : "bg-ink/[0.06] text-ink/45"
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          active ? "bg-green" : "bg-ink/25"
        )}
      />
      {label}: {active ? "On" : "Off"}
    </span>
  );
}

function MiniCount({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-ink/[0.08] bg-white px-3.5 py-2.5">
      <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-ink/48">
        {label}
      </p>
      <p className="font-num mt-0.5 text-base font-bold text-ink">{value}</p>
    </div>
  );
}
