"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";

type CommandAction = {
  id: string;
  label: string;
  subtitle: string;
  group: "Quick Actions" | "Services" | "Account";
  href: string;
  keywords: string;
  accent?: string;
};

const COMMAND_ACTIONS: CommandAction[] = [
  {
    id: "buy-data",
    label: "Buy Data Bundle",
    subtitle: "MTN SME, Airtel, Glo & 9mobile instant delivery",
    group: "Quick Actions",
    href: "/services?service=data",
    keywords: "data bundle sme gifting mtn airtel glo 9mobile internet",
    accent: "#168653",
  },
  {
    id: "fund-wallet",
    label: "Add Money to Wallet",
    subtitle: "Fund instantly via Monnify card or bank transfer",
    group: "Quick Actions",
    href: "/wallet?action=fund",
    keywords: "fund deposit add money wallet topup bank transfer payrant palmpay nin dedicated account",
    accent: "#168653",
  },
  {
    id: "send-money",
    label: "Send Money (P2P)",
    subtitle: "Instant zero-fee transfer to any DataGrid user",
    group: "Quick Actions",
    href: "/wallet?action=send",
    keywords: "send transfer p2p money pay friend phone",
    accent: "#168653",
  },
  {
    id: "buy-airtime",
    label: "Buy Airtime",
    subtitle: "VTU recharge across all Nigerian networks",
    group: "Services",
    href: "/services?service=airtime",
    keywords: "airtime vtu recharge credit phone topup",
  },
  {
    id: "buy-electricity",
    label: "Pay Electricity Bill",
    subtitle: "IKEDC, EKEDC, AEDC, IBEDC & instant meter tokens",
    group: "Services",
    href: "/services?service=electricity",
    keywords: "electricity power light nepa token prepaid postpaid meter ikedc ekedc",
  },
  {
    id: "buy-cable",
    label: "Cable TV Subscription",
    subtitle: "DStv, GOtv & StarTimes with IUC verification",
    group: "Services",
    href: "/services?service=cable",
    keywords: "cable tv dstv gotv startimes iuc smartcard subscription",
  },
  {
    id: "buy-pins",
    label: "Exam Result Pins",
    subtitle: "WAEC, NECO & NABTEB instant scratch pins",
    group: "Services",
    href: "/services?service=pins",
    keywords: "exam pins waec neco nabteb jamb education result checker",
  },
  {
    id: "identity-verify",
    label: "Identity Verification (NIN, BVN & CAC)",
    subtitle: "Verify NIN slip, retrieve NIN by phone, BVN, TIN & CAC",
    group: "Services",
    href: "/services?service=identity",
    keywords: "nin bvn tin cac identity verification slip nimc frsc plate prembly",
  },
  {
    id: "schedules",
    label: "Auto-Pay Schedules",
    subtitle: "Automate daily, weekly or monthly top-ups",
    group: "Services",
    href: "/schedules",
    keywords: "schedule autopay recurring automatic friday data",
  },
  {
    id: "history",
    label: "Activity & Receipts",
    subtitle: "Search orders, download PDF receipts or check status",
    group: "Account",
    href: "/history",
    keywords: "history receipts transactions orders ledger refund dispute",
  },
  {
    id: "analytics",
    label: "Monthly Spend & Analytics",
    subtitle: "30-day spending breakdown and delivery rate",
    group: "Account",
    href: "/analytics",
    keywords: "analytics spend chart monthly insights report",
  },
  {
    id: "referrals",
    label: "Referrals & Rewards",
    subtitle: "Invite friends and earn referral commissions",
    group: "Account",
    href: "/referrals",
    keywords: "referrals rewards bonus commission invite link",
  },
  {
    id: "agent",
    label: "Agent & Developer API",
    subtitle: "Coming soon — wholesale tier & API keys",
    group: "Account",
    href: "/agent",
    keywords: "agent api reseller wholesale keys developer",
  },
  {
    id: "settings",
    label: "Profile & Security",
    subtitle: "Edit name, email, transaction PIN & 2FA",
    group: "Account",
    href: "/settings",
    keywords: "settings profile security pin password 2fa kyc",
  },
];

export function openCustomerCommandPalette() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("datagrid:open-command"));
  }
}

export function CustomerCommandPalette() {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COMMAND_ACTIONS;
    return COMMAND_ACTIONS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.keywords.includes(q)
    );
  }, [query]);

  const closePalette = useCallback(() => {
    setOpen(false);
    setQuery("");
    setActiveIdx(0);
    if (dialogRef.current?.open) {
      dialogRef.current.close();
    }
  }, []);

  const openPalette = useCallback(() => {
    setOpen(true);
    setQuery("");
    setActiveIdx(0);
  }, []);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
      requestAnimationFrame(() => inputRef.current?.focus());
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    const onCustomOpen = () => openPalette();
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("datagrid:open-command", onCustomOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("datagrid:open-command", onCustomOpen);
    };
  }, [openPalette]);

  const navigateTo = useCallback(
    (href: string) => {
      closePalette();
      router.push(href);
    },
    [closePalette, router]
  );

  const safeIdx = filtered.length > 0 ? Math.min(activeIdx, filtered.length - 1) : 0;

  return (
    <dialog
      ref={dialogRef}
      onClose={() => setOpen(false)}
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          closePalette();
        }
      }}
      aria-label="Quick search and actions"
      className="fixed left-1/2 top-[12vh] z-50 m-0 w-[min(92vw,540px)] -translate-x-1/2 overflow-hidden rounded-[22px] border border-ink/10 bg-white p-0 text-ink shadow-[0_28px_80px_-20px_rgba(4,28,19,0.55)]"
    >
      <div className="flex items-center gap-3 border-b border-ink/[0.08] px-4 py-3.5">
        <svg
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="shrink-0 text-ink/45"
          aria-hidden
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" strokeLinecap="round" />
        </svg>
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIdx(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActiveIdx((idx) => (filtered.length ? (idx + 1) % filtered.length : 0));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActiveIdx((idx) =>
                filtered.length ? (idx - 1 + filtered.length) % filtered.length : 0
              );
            } else if (e.key === "Enter" && filtered[safeIdx]) {
              e.preventDefault();
              navigateTo(filtered[safeIdx].href);
            }
          }}
          placeholder="Buy data, send money, pay electricity, find receipt…"
          className="w-full bg-transparent text-sm text-ink placeholder:text-ink/40 focus:outline-none"
        />
        <button
          type="button"
          onClick={closePalette}
          className="shrink-0 rounded-lg border border-ink/10 bg-[#f5f4ef] px-2 py-1 font-mono-num text-[10px] font-semibold text-ink/55 hover:text-ink"
        >
          ESC
        </button>
      </div>

      <div className="max-h-[58vh] overflow-y-auto p-2">
        {filtered.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-ink/50">
            No matching services or pages for &ldquo;{query}&rdquo;.
          </p>
        ) : (
          <ul role="listbox" className="space-y-0.5">
            {filtered.map((item, idx) => {
              const selected = idx === safeIdx;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => navigateTo(item.href)}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-[14px] px-3.5 py-2.5 text-left transition",
                      selected ? "bg-[#f5f4ef]" : "hover:bg-[#f5f4ef]/70"
                    )}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-semibold text-ink">
                        {item.label}
                      </p>
                      <p className="truncate text-xs text-ink/50">
                        {item.subtitle}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono-num text-[10px] font-semibold uppercase tracking-wider text-ink/40">
                      {item.group}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </dialog>
  );
}
