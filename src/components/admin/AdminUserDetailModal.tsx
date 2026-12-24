"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { wholesalerLabel } from "@/components/admin/format";
import { activeCopy, kycCopy, roleCopy } from "@/components/admin/confirm-copy";
import { ChipFilter, ConfirmDialog, type ConfirmRequest, Fact, LoadError, Notice } from "@/components/admin/tables";
import { EmptyState, ServiceTile } from "@/components/admin/ui";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatusBadge, formatServiceLabel } from "@/components/ui/StatusBadge";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";
import { formatNigeriaDateTime } from "@/lib/time";

type TabKey = "overview" | "wallet" | "transactions" | "security";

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
  { key: "overview", label: "Overview" },
  { key: "wallet", label: "Wallet" },
  { key: "transactions", label: "Transactions" },
  { key: "security", label: "Security" },
];

const TAB_INDEX: Record<TabKey, number> = {
  overview: 0,
  wallet: 1,
  transactions: 2,
  security: 3,
};

const ROLE_LABELS: Record<string, string> = {
  USER: "Customer",
  AGENT: "Agent",
  ADMIN: "Admin",
  SUPER_ADMIN: "Super admin",
};

const TX_FILTERS = [
  { value: "ALL", label: "All" },
  { value: "DELIVERED", label: "Delivered" },
  { value: "WALLET_FUND", label: "Deposits" },
  { value: "PENDING", label: "Pending" },
  { value: "FAILED", label: "Failed" },
] as const;

function userInitials(name: string | null, phone: string): string {
  if (name && name.trim()) {
    return (
      name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() || "")
        .join("") || "IP"
    );
  }
  return phone.slice(-2) || "IP";
}

interface AdminUserDetailModalProps {
  userId: string | null;
  onClose: () => void;
  onMutateUser: (id: string, patch: Record<string, unknown>) => Promise<void>;
  mutating?: boolean;
  /** Error from the last staff action, shown inside the panel. */
  actionError?: string | null;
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
      actionError={props.actionError}
    />
  );
}

function AdminUserDetailDialog({
  userId,
  onClose,
  onMutateUser,
  mutating = false,
  actionError,
}: Omit<AdminUserDetailModalProps, "userId"> & { userId: string }) {
  const titleId = useId();
  const tabBaseId = useId();
  const reduced = useReducedMotion();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closingRef = useRef(false);
  const tabRefs = useRef<Record<TabKey, HTMLButtonElement | null>>({
    overview: null,
    transactions: null,
    wallet: null,
    security: null,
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
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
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
      // A close event queued by an effect re-run (dev Strict Mode) arrives after
      // the dialog is open again; only a real close should dismiss the panel.
      if (dialog.open) return;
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
      className="modal-animated my-0 ml-auto mr-0 h-dvh max-h-dvh w-full max-w-full flex-col overflow-hidden border-l border-line bg-canvas p-0 text-ink shadow-lift open:flex sm:w-[38rem] sm:rounded-l-sheet"
    >
      <header className="shrink-0 border-b border-line bg-card px-4 pt-4 sm:px-6 sm:pt-5">
        <div className="flex items-start gap-3">
          <span
            aria-hidden
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-info-soft text-sm font-semibold text-forest"
          >
            {u ? userInitials(u.name, u.phone) : <Icon name="user" size={20} />}
          </span>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="truncate text-base font-semibold text-ink">
              {u ? u.name || u.phone : loading ? "Loading customer…" : "Customer"}
            </h2>
            <p className="num truncate text-xs text-ink/60">
              {u
                ? `${u.phone}${u.email ? ` · ${u.email}` : ""}`
                : "Profile, wallet, orders and security"}
            </p>
            {u ? (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <StatusBadge status={u.isActive ? "ACTIVE" : "SUSPENDED"} size="xs" />
                <span className="rounded-full bg-well px-2 py-0.5 text-[11px] font-medium text-ink/72">
                  {ROLE_LABELS[u.role] || u.role}
                </span>
                <span className="rounded-full bg-well px-2 py-0.5 text-[11px] font-medium text-ink/72">
                  KYC {u.kycTier}
                </span>
              </div>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => void requestAnimatedClose()}
            aria-label="Close user details"
            className="pressable grid h-11 w-11 shrink-0 place-items-center rounded-full bg-well text-ink hover:bg-info-soft"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        <div role="tablist" aria-label="Customer information tabs" className="mt-3 flex">
          {TABS.map((tab, idx) => {
            const selected = activeTab === tab.key;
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
                  "relative flex min-h-11 flex-1 items-center justify-center gap-1 whitespace-nowrap px-1 text-[13px] transition-colors sm:flex-none sm:px-4",
                  selected ? "font-semibold text-ink" : "font-medium text-ink/60 hover:text-ink"
                )}
              >
                <span>{tab.label}</span>
                {tab.key === "transactions" && data ? (
                  <span className="num rounded-full bg-well px-1.5 text-[11px] text-ink/60">
                    {data.transactions.length}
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
                    className="absolute inset-x-1 bottom-0 h-[3px] rounded-t-full bg-brand"
                    aria-hidden
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </header>

      {actionError ? (
        <Notice tone="danger" className="mx-4 mt-3 shrink-0 sm:mx-6">
          {actionError}
        </Notice>
      ) : null}

      <div className="relative min-h-0 flex-1 overflow-hidden">
        {loading && !data ? (
          <div className="h-full space-y-3 overflow-y-auto p-4 sm:px-6" aria-busy="true">
            <span className="sr-only">Loading customer</span>
            <Skeleton className="h-44 rounded-card" />
            <Skeleton className="h-20 rounded-card" />
            <Skeleton className="h-28 rounded-card" />
          </div>
        ) : error ? (
          <div className="flex h-full items-center justify-center p-6">
            <div className="w-full max-w-sm">
              <LoadError title="Customer could not load" message={error} onRetry={() => void reloadDetail()} />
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
              className="h-full space-y-3 overflow-y-auto overscroll-contain p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] sm:px-6"
            >
              {activeTab === "overview" ? (
                <>
                  <dl className="surface grid grid-cols-3 gap-3 p-4">
                    <Fact label="Wallet balance" num value={formatNaira(w.mainBalance)} />
                    <Fact label="Commission" num value={formatNaira(w.commissionBalance)} />
                    <Fact label="Lifetime volume" num value={formatNaira(u.lifetimeVolume)} />
                  </dl>

                  <section className="surface p-4">
                    <h3 className="text-[15px] font-semibold text-ink">Profile</h3>
                    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3.5">
                      <Fact label="Full name" value={u.name || "Not set"} />
                      <Fact label="Phone" value={u.phone} num />
                      <Fact label="Email" value={<span className="break-all">{u.email || "Not set"}</span>} />
                      <Fact label="Referral code" value={u.referralCode} num />
                      <Fact label="KYC tier and status" value={`${u.kycTier} · ${u.kycStatus.charAt(0)}${u.kycStatus.slice(1).toLowerCase()}`} />
                      <Fact
                        label="Referred by"
                        value={
                          u.referredBy
                            ? `${u.referredBy.name || "User"} (${u.referredBy.phoneLocal})`
                            : "Direct signup"
                        }
                      />
                      <Fact label="Joined" value={formatNigeriaDateTime(u.createdAt)} num />
                    </dl>
                  </section>

                  <dl className="surface grid grid-cols-4 gap-2 p-4 text-center">
                    <Fact label="Orders" value={u.counts.transactions} num />
                    <Fact label="Referrals" value={u.counts.referrals} num />
                    <Fact label="Disputes" value={u.counts.disputes} num />
                    <Fact label="API keys" value={u.counts.apiKeys} num />
                  </dl>

                  <section className="surface p-4">
                    <h3 className="text-[15px] font-semibold text-ink">Staff actions</h3>
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <ButtonLink
                        href={`/admin/wallets?phone=${encodeURIComponent(u.phone)}`}
                        variant="secondary"
                        onClick={() => void requestAnimatedClose()}
                      >
                        Credit wallet
                      </ButtonLink>
                      <Button
                        variant="ghost"
                        disabled={mutating}
                        onClick={() =>
                          setConfirm({
                            ...roleCopy(u),
                            onConfirm: () =>
                              void runAction({ role: u.role === "AGENT" ? "USER" : "AGENT" }),
                          })
                        }
                      >
                        {u.role === "AGENT" ? "Demote to customer" : "Promote to agent"}
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={mutating}
                        onClick={() =>
                          setConfirm({
                            ...kycCopy(u),
                            onConfirm: () =>
                              void runAction({ kycStatus: "APPROVED", kycTier: "T1" }),
                          })
                        }
                      >
                        Approve KYC T1
                      </Button>
                      <Button
                        variant={u.isActive ? "danger" : "primary"}
                        disabled={mutating}
                        onClick={() =>
                          setConfirm({
                            ...activeCopy(u),
                            onConfirm: () => void runAction({ isActive: !u.isActive }),
                          })
                        }
                      >
                        {u.isActive ? "Suspend account" : "Reactivate account"}
                      </Button>
                    </div>
                  </section>
                </>
              ) : null}

              {activeTab === "wallet" ? (
                <>
                  <section className="forest-card p-5">
                    <p className="text-[13px] font-medium text-moss-light">Spendable balance</p>
                    <p className="num mt-1 break-words text-[32px] font-bold leading-10 tracking-[-0.03em] text-white">
                      {formatNaira(w.mainBalance)}
                    </p>
                    <p className="mt-2 text-xs text-moss-light">
                      Commission{" "}
                      <span className="num font-semibold text-white">{formatNaira(w.commissionBalance)}</span>
                    </p>
                  </section>

                  <dl className="surface grid grid-cols-3 gap-3 p-4">
                    <Fact
                      label={`Deposits (${w.depositCount})`}
                      num
                      value={formatNaira(w.totalDeposited)}
                    />
                    <Fact
                      label={`Spent (${w.vtuOrderCount} orders)`}
                      num
                      value={formatNaira(w.totalSpent)}
                    />
                    <Fact
                      label="Profit"
                      num
                      value={w.totalProfit != null ? formatNaira(w.totalProfit) : "—"}
                    />
                  </dl>

                  <section className="surface overflow-hidden">
                    <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
                      <h3 className="text-[15px] font-semibold text-ink">Bank accounts</h3>
                      <span className="text-xs text-ink/60">{data.virtualAccounts.length} linked</span>
                    </div>
                    {data.virtualAccounts.length === 0 ? (
                      <EmptyState
                        icon="bank"
                        title="No bank account yet"
                        message="This customer has not activated a dedicated account."
                      />
                    ) : (
                      <ul>
                        {data.virtualAccounts.map((va) => (
                          <li key={va.id} className="flex items-start gap-3 border-b border-line px-4 py-3 last:border-0">
                            <div className="min-w-0 flex-1">
                              <p className="num text-base font-semibold text-ink">{va.accountNumber}</p>
                              <p className="text-[13px] text-ink/72">
                                {va.accountName} · {va.bankName}
                              </p>
                              <p className="mt-0.5 break-all text-xs text-ink/60">
                                {va.provider}
                                {va.isActive ? "" : " (inactive)"} · Ref {va.providerRef || "—"} · Created{" "}
                                {formatNigeriaDateTime(va.createdAt)}
                              </p>
                            </div>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="max-lg:h-11"
                              onClick={() => void copyText(`va-${va.id}`, va.accountNumber)}
                            >
                              <Icon name={copiedKey === `va-${va.id}` ? "check" : "copy"} size={15} />
                              {copiedKey === `va-${va.id}` ? "Copied" : "Copy"}
                            </Button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>

                  <section className="surface overflow-hidden">
                    <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
                      <h3 className="text-[15px] font-semibold text-ink">Wallet ledger</h3>
                      <span className="text-xs text-ink/60">Latest {w.ledger.length}</span>
                    </div>
                    {w.ledger.length === 0 ? (
                      <EmptyState icon="wallet" title="No wallet entries yet" />
                    ) : (
                      <ul>
                        {w.ledger.map((row) => {
                          const isCredit = row.direction === "CREDIT";
                          return (
                            <li
                              key={row.id}
                              className="flex items-start justify-between gap-3 border-b border-line px-4 py-3 last:border-0"
                            >
                              <div className="min-w-0">
                                <p className="break-words text-[13px] font-medium text-ink">
                                  {row.memo || (isCredit ? "Credit" : "Debit")}
                                </p>
                                <p className="num mt-0.5 text-xs text-ink/60">
                                  {formatNigeriaDateTime(row.createdAt)}
                                </p>
                              </div>
                              <div className="shrink-0 text-right">
                                <p className={cn("num text-[13px] font-semibold", isCredit ? "text-success" : "text-ink")}>
                                  {isCredit ? "+" : "−"}
                                  {formatNaira(row.amount)}
                                </p>
                                <p className="num text-xs text-ink/60">
                                  Balance {formatNaira(row.balanceAfter)}
                                </p>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                </>
              ) : null}

              {activeTab === "transactions" ? (
                <>
                  <ChipFilter
                    label="Filter orders"
                    value={txFilter}
                    onChange={setTxFilter}
                    options={TX_FILTERS}
                  />
                  <p className="text-xs text-ink/60">
                    Showing {filteredTransactions.length} of {data.transactions.length}
                  </p>
                  <div className="surface overflow-hidden">
                    {filteredTransactions.length === 0 ? (
                      <EmptyState icon="receipt" title="No orders match this filter" />
                    ) : (
                      <ul>
                        {filteredTransactions.map((tx) => (
                          <li key={tx.id}>
                            <Link
                              href={`/admin/transactions/${tx.orderRef}`}
                              onClick={() => void requestAnimatedClose()}
                              className="list-row items-start! !px-3.5 py-3"
                            >
                              <ServiceTile service={tx.service} networkCode={tx.networkCode} />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[13px] font-semibold text-ink">
                                  {tx.planLabel || formatServiceLabel(tx.service)}
                                </span>
                                <span className="num block truncate text-xs text-ink/60">
                                  {tx.recipient || tx.orderRef}
                                  {tx.wholesaler ? ` · ${wholesalerLabel(tx.wholesaler)}` : ""}
                                </span>
                                <span className="num block truncate text-xs text-ink/60">
                                  {formatNigeriaDateTime(tx.createdAt)}
                                </span>
                              </span>
                              <span className="flex shrink-0 flex-col items-end gap-1">
                                <span className="num text-[13px] font-semibold text-ink">
                                  {formatNaira(tx.amount)}
                                </span>
                                <StatusBadge status={tx.status} size="xs" />
                                {tx.profit !== null ? (
                                  <span className={cn("num text-xs", tx.profit >= 0 ? "text-success" : "text-danger")}>
                                    Profit {tx.profit >= 0 ? "+" : "−"}
                                    {formatNaira(Math.abs(tx.profit))}
                                  </span>
                                ) : null}
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              ) : null}

              {activeTab === "security" ? (
                <>
                  <section className="surface overflow-hidden">
                    <h3 className="border-b border-line px-4 py-3 text-[15px] font-semibold text-ink">
                      Sign-in and protection
                    </h3>
                    <ul>
                      {[
                        { label: "Transaction PIN", on: u.hasPin },
                        { label: "Email two-factor", on: u.totpEnabled },
                        { label: "Google linked", on: u.googleLinked },
                      ].map((item) => (
                        <li key={item.label} className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 text-[13px]">
                          <span className="font-medium text-ink">{item.label}</span>
                          <StatusBadge
                            status={item.on ? "ENABLED" : "OFF"}
                            label={item.on ? "On" : "Off"}
                            size="xs"
                          />
                        </li>
                      ))}
                      <li className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]">
                        <span className="font-medium text-ink">Last sign-in</span>
                        <span className="num text-ink/72">
                          {u.lastLoginAt ? formatNigeriaDateTime(u.lastLoginAt) : "Never recorded"}
                        </span>
                      </li>
                    </ul>
                  </section>

                  <section className="surface overflow-hidden">
                    <h3 className="border-b border-line px-4 py-3 text-[15px] font-semibold text-ink">
                      KYC records
                    </h3>
                    {data.kycDocuments.length === 0 ? (
                      <EmptyState icon="id-card" title="No KYC submissions" />
                    ) : (
                      <ul>
                        {data.kycDocuments.map((doc) => (
                          <li key={doc.id} className="border-b border-line px-4 py-3 last:border-0">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-[13px] font-medium text-ink">
                                {doc.docType} ({doc.tier})
                              </p>
                              <StatusBadge status={doc.status} size="xs" />
                            </div>
                            <p className="mt-0.5 break-words text-xs text-ink/60">
                              {doc.masked ? `ID ${doc.masked}` : "Verified record"}
                              {doc.provider ? ` · ${doc.provider}` : ""}
                              {doc.reviewNote ? ` · ${doc.reviewNote}` : ""}
                            </p>
                            <p className="num text-xs text-ink/60">{formatNigeriaDateTime(doc.createdAt)}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </>
              ) : null}
            </motion.div>
          </AnimatePresence>
        ) : null}
      </div>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </dialog>
  );
}
