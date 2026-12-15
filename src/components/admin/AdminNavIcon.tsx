import type { AdminNavIcon } from "@/components/admin/admin-nav";

export function AdminIcon({
  name,
  className = "h-[17px] w-[17px]",
}: {
  name: AdminNavIcon;
  className?: string;
}) {
  const common = {
    className,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  switch (name) {
    case "overview":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7.5" height="8.5" rx="2" />
          <rect x="13.5" y="3" width="7.5" height="5.5" rx="2" />
          <rect x="13.5" y="11.5" width="7.5" height="9.5" rx="2" />
          <rect x="3" y="14.5" width="7.5" height="6.5" rx="2" />
        </svg>
      );
    case "analytics":
      return (
        <svg {...common}>
          <path d="M4 19h16" />
          <path d="m5 15 4.5-4.5 3.5 3 6-7" />
          <path d="M16 6.5h3v3" />
        </svg>
      );
    case "transactions":
      return (
        <svg {...common}>
          <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
          <path d="M3.5 10h17" />
          <path d="M7.5 15h4" />
        </svg>
      );
    case "users":
      return (
        <svg {...common}>
          <circle cx="9" cy="8" r="3.2" />
          <path d="M3.5 19c.6-3.2 2.8-4.8 5.5-4.8s4.9 1.6 5.5 4.8" />
          <circle cx="16.5" cy="9" r="2.3" />
          <path d="M16.5 14.2c2 0 3.5 1.1 4 3.5" />
        </svg>
      );
    case "disputes":
      return (
        <svg {...common}>
          <path d="M12 3 4.5 6.2v5.4c0 4.6 3.1 8.3 7.5 9.4 4.4-1.1 7.5-4.8 7.5-9.4V6.2L12 3Z" />
          <path d="M12 8.5v4" />
          <circle cx="12" cy="15.8" r="0.6" fill="currentColor" />
        </svg>
      );
    case "plans":
      return (
        <svg {...common}>
          <path d="M20.2 12.6 12.6 20.2a2 2 0 0 1-2.8 0L3.5 14V4.5A1 1 0 0 1 4.5 3.5H14l6.2 6.3a2 2 0 0 1 0 2.8Z" />
          <circle cx="8.2" cy="8.2" r="1.2" fill="currentColor" />
        </svg>
      );
    case "rails":
      return (
        <svg {...common}>
          <path d="M7 7h11l-3-3" />
          <path d="M17 17H6l3 3" />
          <circle cx="5.5" cy="7" r="1.5" />
          <circle cx="18.5" cy="17" r="1.5" />
        </svg>
      );
    case "settings":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
        </svg>
      );
  }
}
