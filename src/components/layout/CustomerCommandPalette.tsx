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
import { Glyph, type GlyphName } from "@/components/ui/Glyph";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { step } from "@/components/layout/motion";

type CommandAction = {
  id: string;
  label: string;
  subtitle: string;
  group: "Money" | "Buy" | "More";
  href: string;
  keywords: string;
  glyph: GlyphName;
};

const COMMAND_ACTIONS: CommandAction[] = [
  { id: "fund-wallet", glyph: "add", label: "Add money", subtitle: "By bank transfer", group: "Money", href: "/wallet?action=fund", keywords: "fund deposit add money wallet topup bank transfer payrant palmpay nin dedicated account" },
  { id: "send-money", glyph: "send", label: "Send money", subtitle: "To another DataGrid wallet", group: "Money", href: "/wallet?action=send", keywords: "send transfer p2p money pay friend phone" },
  { id: "history", glyph: "activity", label: "Activity", subtitle: "Orders and receipts", group: "Money", href: "/history", keywords: "history receipts transactions orders ledger refund dispute pdf" },
  { id: "buy-data", glyph: "data", label: "Buy data", subtitle: "MTN, Airtel, Glo and 9mobile", group: "Buy", href: "/services?service=data", keywords: "data bundle sme gifting mtn airtel glo 9mobile internet" },
  { id: "buy-airtime", glyph: "airtime", label: "Buy airtime", subtitle: "Any amount, all networks", group: "Buy", href: "/services?service=airtime", keywords: "airtime vtu recharge credit phone topup" },
  { id: "buy-electricity", glyph: "electricity", label: "Pay electricity", subtitle: "Prepaid token or postpaid bill", group: "Buy", href: "/services?service=electricity", keywords: "electricity power light nepa token prepaid postpaid meter ikedc ekedc aedc ibedc" },
  { id: "buy-cable", glyph: "cable", label: "Cable TV", subtitle: "DStv, GOtv and StarTimes", group: "Buy", href: "/services?service=cable", keywords: "cable tv dstv gotv startimes iuc smartcard subscription" },
  { id: "buy-pins", glyph: "pins", label: "Exam pins", subtitle: "WAEC, NECO and NABTEB", group: "Buy", href: "/services?service=pins", keywords: "exam pins waec neco nabteb education result checker" },
  { id: "identity-verify", glyph: "identity", label: "NIN and BVN", subtitle: "Slips, TIN and CAC checks", group: "Buy", href: "/services?service=identity", keywords: "nin bvn tin cac identity verification slip nimc prembly" },
  { id: "schedules", glyph: "autopay", label: "Auto-pay", subtitle: "Purchases that repeat", group: "More", href: "/schedules", keywords: "schedule autopay recurring automatic friday data" },
  { id: "analytics", glyph: "insights", label: "Insights", subtitle: "Where your money goes", group: "More", href: "/analytics", keywords: "analytics spend chart monthly insights report" },
  { id: "referrals", glyph: "refer", label: "Refer", subtitle: "Invite people and earn", group: "More", href: "/referrals", keywords: "referrals rewards bonus commission invite link" },
  { id: "agent", glyph: "agent", label: "Agent", subtitle: "Reseller prices and API", group: "More", href: "/agent", keywords: "agent api reseller wholesale keys developer" },
  { id: "settings", glyph: "settings", label: "Profile", subtitle: "PIN, sign-in codes and NIN", group: "More", href: "/settings", keywords: "settings profile security pin password 2fa kyc name email" },
  { id: "help", glyph: "help", label: "Help", subtitle: "Tickets, disputes and chat", group: "More", href: "/help", keywords: "help support contact ticket dispute chat whatsapp problem" },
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
      className="modal-animated fixed left-1/2 top-[max(12px,8vh)] z-50 m-0 w-[min(calc(100vw-16px),620px)] -translate-x-1/2 overflow-hidden rounded-[26px] bg-card p-2 text-ink shadow-lift backdrop:bg-scrim/40"
    >
      <div className="flex items-center gap-3 rounded-[18px] bg-well py-1.5 pl-4 pr-1.5">
        <Icon name="search" size={20} className="text-ink/72" />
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
          placeholder="Where to?"
          aria-label="Search services and pages"
          className="h-12 min-w-0 flex-1 bg-transparent text-[17px] font-semibold text-ink placeholder:font-normal placeholder:text-ink/65 focus:outline-none focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        <button
          type="button"
          onClick={closePalette}
          aria-label="Close search"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-control text-ink/72 transition hover:bg-well-2 hover:text-ink"
        >
          <Icon name="x" size={18} />
        </button>
      </div>

      <div className="max-h-[min(66vh,560px)] overflow-y-auto overscroll-contain pt-1">
        {filtered.length === 0 ? (
          <p className="px-4 py-10 text-[15px] text-ink/72">Nothing found for &ldquo;{query}&rdquo;.</p>
        ) : (
          // A quicker setting than a page, so typing never waits.
          <ul role="listbox" aria-label="Results" className="[--rise-step:18ms] [--rise-time:0.24s]">
            {filtered.map((item, idx) => {
              const selected = idx === safeIdx;
              return (
                <Fragment key={item.id}>
                  {filtered[idx - 1]?.group !== item.group && (
                    <li
                      role="presentation"
                      className="rise px-4 pb-1.5 pt-4 text-[13px] font-semibold text-ink/65"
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
                        "flex min-h-14 w-full items-center gap-4 rounded-[18px] px-4 py-2 text-left",
                        selected && "on-forest bg-forest"
                      )}
                    >
                      <Glyph name={item.glyph} size={24} cut={selected ? "var(--forest)" : "var(--card)"} />
                      <span className="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-2.5">
                        <span className="block text-[15px] font-bold text-ink">{item.label}</span>
                        <span className="block truncate text-[13px] text-ink/72">{item.subtitle}</span>
                      </span>
                      <Icon name="arrow-right" size={18} className={cn(!selected && "invisible")} />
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
