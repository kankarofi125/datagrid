"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { Icon, type IconName } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { step } from "@/components/layout/motion";

type CommandAction = {
  id: string;
  label: string;
  subtitle: string;
  group: "Quick actions" | "Services" | "Account";
  href: string;
  keywords: string;
  icon: IconName;
};

const COMMAND_ACTIONS: CommandAction[] = [
  {
    id: "buy-data",
    icon: "data",
    label: "Buy data bundle",
    subtitle: "MTN SME, Airtel, Glo & 9mobile instant delivery",
    group: "Quick actions",
    href: "/services?service=data",
    keywords: "data bundle sme gifting mtn airtel glo 9mobile internet",
  },
  {
    id: "fund-wallet",
    icon: "plus",
    label: "Add money to wallet",
    subtitle: "Fund instantly via Monnify card or bank transfer",
    group: "Quick actions",
    href: "/wallet?action=fund",
    keywords: "fund deposit add money wallet topup bank transfer payrant palmpay nin dedicated account",
  },
  {
    id: "send-money",
    icon: "send",
    label: "Send money",
    subtitle: "Instant zero-fee transfer to any DataGrid user",
    group: "Quick actions",
    href: "/wallet?action=send",
    keywords: "send transfer p2p money pay friend phone",
  },
  {
    id: "buy-airtime",
    icon: "phone",
    label: "Buy airtime",
    subtitle: "VTU recharge across all Nigerian networks",
    group: "Services",
    href: "/services?service=airtime",
    keywords: "airtime vtu recharge credit phone topup",
  },
  {
    id: "buy-electricity",
    icon: "bolt",
    label: "Pay electricity bill",
    subtitle: "IKEDC, EKEDC, AEDC, IBEDC & instant meter tokens",
    group: "Services",
    href: "/services?service=electricity",
    keywords: "electricity power light nepa token prepaid postpaid meter ikedc ekedc",
  },
  {
    id: "buy-cable",
    icon: "tv",
    label: "Cable TV subscription",
    subtitle: "DStv, GOtv & StarTimes with IUC verification",
    group: "Services",
    href: "/services?service=cable",
    keywords: "cable tv dstv gotv startimes iuc smartcard subscription",
  },
  {
    id: "buy-pins",
    icon: "cap",
    label: "Exam result pins",
    subtitle: "WAEC, NECO & NABTEB instant scratch pins",
    group: "Services",
    href: "/services?service=pins",
    keywords: "exam pins waec neco nabteb jamb education result checker",
  },
  {
    id: "identity-verify",
    icon: "id-card",
    label: "Identity verification (NIN, BVN & CAC)",
    subtitle: "Verify NIN slip, retrieve NIN by phone, BVN, TIN & CAC",
    group: "Services",
    href: "/services?service=identity",
    keywords: "nin bvn tin cac identity verification slip nimc frsc plate prembly",
  },
  {
    id: "schedules",
    icon: "repeat",
    label: "Auto-pay schedules",
    subtitle: "Automate daily, weekly or monthly top-ups",
    group: "Services",
    href: "/schedules",
    keywords: "schedule autopay recurring automatic friday data",
  },
  {
    id: "history",
    icon: "receipt",
    label: "Activity & receipts",
    subtitle: "Search orders, download PDF receipts or check status",
    group: "Account",
    href: "/history",
    keywords: "history receipts transactions orders ledger refund dispute",
  },
  {
    id: "analytics",
    icon: "chart",
    label: "Monthly spend & analytics",
    subtitle: "30-day spending breakdown and delivery rate",
    group: "Account",
    href: "/analytics",
    keywords: "analytics spend chart monthly insights report",
  },
  {
    id: "referrals",
    icon: "gift",
    label: "Referrals & rewards",
    subtitle: "Invite friends and earn referral commissions",
    group: "Account",
    href: "/referrals",
    keywords: "referrals rewards bonus commission invite link",
  },
  {
    id: "agent",
    icon: "code",
    label: "Agent & developer API",
    subtitle: "Coming soon — wholesale tier & API keys",
    group: "Account",
    href: "/agent",
    keywords: "agent api reseller wholesale keys developer",
  },
  {
    id: "settings",
    icon: "settings",
    label: "Profile & security",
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

  // Nothing is reset here, so the list holds still while the panel fades out.
  const closePalette = useCallback(() => {
    setOpen(false);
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
        if (dialogRef.current?.open) closePalette();
        else openPalette();
      }
    };
    const onCustomOpen = () => openPalette();
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("datagrid:open-command", onCustomOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("datagrid:open-command", onCustomOpen);
    };
  }, [openPalette, closePalette]);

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
      className="modal-animated fixed left-1/2 top-[max(12px,8vh)] z-50 m-0 w-[min(calc(100vw-24px),560px)] -translate-x-1/2 overflow-hidden rounded-card border border-line bg-card p-0 text-ink shadow-lift backdrop:bg-scrim/40"
    >
      <div className="flex items-center gap-3 border-b border-line py-2 pl-4 pr-2">
        <Icon name="search" size={18} className="text-ink/60" />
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
          placeholder="Search services and pages"
          aria-label="Search services and pages"
          className="h-11 min-w-0 flex-1 bg-transparent text-[15px] text-ink placeholder:text-ink/60 focus:outline-none focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        <button
          type="button"
          onClick={closePalette}
          aria-label="Close search"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-control text-ink/60 transition hover:bg-well hover:text-ink"
        >
          <Icon name="x" size={18} />
        </button>
      </div>

      <div className="max-h-[min(60vh,480px)] overflow-y-auto overscroll-contain p-2">
        {filtered.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-ink/60">
            No matching services or pages for &ldquo;{query}&rdquo;.
          </p>
        ) : (
          // A quicker setting than a page, so typing never waits.
          <ul role="listbox" className="space-y-0.5 [--rise-step:18ms] [--rise-time:0.24s]">
            {filtered.map((item, idx) => {
              const selected = idx === safeIdx;
              return (
                <Fragment key={item.id}>
                  {filtered[idx - 1]?.group !== item.group && (
                    <li
                      role="presentation"
                      className="rise px-3 pb-1 pt-2 text-xs font-medium text-ink/60"
                      style={step(idx)}
                    >
                      {item.group}
                    </li>
                  )}
                  <li className="rise" style={step(idx)}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => navigateTo(item.href)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-control px-3 py-2 text-left transition",
                        selected ? "bg-well" : "hover:bg-well"
                      )}
                    >
                      <span
                        className={selected ? "icon-tile-brand" : "icon-tile"}
                        aria-hidden
                      >
                        <Icon name={item.icon} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-ink">
                          {item.label}
                        </span>
                        <span className="block truncate text-xs text-ink/60">
                          {item.subtitle}
                        </span>
                      </span>
                      <Icon
                        name="arrow-right"
                        size={16}
                        className={cn("text-brand", !selected && "invisible")}
                      />
                    </button>
                  </li>
                </Fragment>
              );
            })}
          </ul>
        )}
      </div>
    </dialog>
  );
}
