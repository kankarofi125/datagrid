import type { ReactNode, SVGProps } from "react";
import { cn } from "@/lib/cn";

/** 24px grid, 1.75px rounded strokes, currentColor. */
const PATHS = {
  home: <><path d="M3.5 10.5 12 3.5l8.5 7" /><path d="M5.5 9.5V20h13V9.5" /><path d="M10 20v-5h4v5" /></>,
  wallet: <><path d="M18 7V5.5A1.5 1.5 0 0 0 16.5 4h-11A2.5 2.5 0 0 0 3 6.5v11A2.5 2.5 0 0 0 5.5 20h13a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-13A2.5 2.5 0 0 1 3 4.8" /><path d="M16.5 13.5h.01" /></>,
  activity: <path d="M3 12h4l3-8 4 16 3-8h4" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  grid: <><rect x="4" y="4" width="7" height="7" rx="2" /><rect x="13" y="4" width="7" height="7" rx="2" /><rect x="4" y="13" width="7" height="7" rx="2" /><rect x="13" y="13" width="7" height="7" rx="2" /></>,
  list: <><path d="M9 6h11M9 12h11M9 18h11" /><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  send: <><path d="M20.5 3.5 10 14" /><path d="m20.5 3.5-6.5 17-4-6.5-6.5-4Z" /></>,
  "arrow-right": <path d="M5 12h14M13 6l6 6-6 6" />,
  "arrow-left": <path d="M19 12H5M11 6l-6 6 6 6" />,
  back: <path d="M19 12H5M11 6l-6 6 6 6" />,
  "arrow-up-right": <path d="M7 17 17 7M8 7h9v9" />,
  "arrow-down-left": <path d="M17 7 7 17M16 17H7V8" />,
  swap: <path d="M7 4 3.5 7.5 7 11M3.5 7.5H17M17 13l3.5 3.5L17 20M20.5 16.5H7" />,
  repeat: <><path d="m17 3 3.5 3.5L17 10" /><path d="M3.5 11.5v-1a4 4 0 0 1 4-4h13" /><path d="M7 21l-3.5-3.5L7 14" /><path d="M20.5 12.5v1a4 4 0 0 1-4 4h-13" /></>,
  copy: <><rect x="9" y="9" width="11" height="11" rx="2.5" /><path d="M5.5 15H5a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 5 3.5h8.5A1.5 1.5 0 0 1 15 5v.5" /></>,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  "check-circle": <><circle cx="12" cy="12" r="8.5" /><path d="m8.5 12.2 2.5 2.5 4.7-5" /></>,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  alert: <><path d="M10.3 4.4 2.9 17.2A2 2 0 0 0 4.6 20h14.8a2 2 0 0 0 1.7-2.8L13.7 4.4a2 2 0 0 0-3.4 0Z" /><path d="M12 9.5v4M12 16.8h.01" /></>,
  info: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 8h.01" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.4-4.4" /></>,
  bell: <><path d="M6 9.5a6 6 0 0 1 12 0c0 4 1.5 5.5 2 6.5H4c.5-1 2-2.5 2-6.5Z" /><path d="M10 19.5a2.2 2.2 0 0 0 4 0" /></>,
  eye: <><path d="M2.5 12S6 5.5 12 5.5 21.500 12 21.500 12 18 18.500 12 18.500 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="3" /></>,
  "eye-off": <><path d="M9.9 5.8a9 9 0 0 1 2.1-.3c6 0 9.500 6.500 9.500 6.500a17 17 0 0 1-2.4 3.2M6.2 7.3A16.500 16.500 0 0 0 2.5 12S6 18.500 12 18.500a9 9 0 0 0 4-.9" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M4 4l16 16" /></>,
  "chevron-down": <path d="m6 9 6 6 6-6" />,
  "chevron-up": <path d="m6 15 6-6 6 6" />,
  "chevron-left": <path d="m15 6-6 6 6 6" />,
  "chevron-right": <path d="m9 6 6 6-6 6" />,
  data: <><path d="M3 9.5a13 13 0 0 1 18 0" /><path d="M6.200 13a8.500 8.500 0 0 1 11.600 0" /><path d="M9.400 16.300a4 4 0 0 1 5.200 0" /><path d="M12 19.500h.01" /></>,
  signal: <path d="M5 19v-3M9.700 19v-6M14.300 19V9M19 19V5" />,
  phone: <><rect x="6.500" y="2.500" width="11" height="19" rx="3" /><path d="M11 18h2" /></>,
  bolt: <path d="M13 2.500 4.500 13.500H11l-1 8 8.500-11H12Z" />,
  tv: <><rect x="3" y="7" width="18" height="12.500" rx="2.500" /><path d="m8 3 4 4 4-4" /></>,
  cap: <><path d="M12 4.500 2.500 9l9.500 4.500L21.500 9Z" /><path d="M6 11v4.500c1.500 1.700 3.500 2.500 6 2.500s4.500-.8 6-2.500V11M21.500 9v5" /></>,
  "id-card": <><rect x="3" y="5" width="18" height="14" rx="2.500" /><circle cx="8.500" cy="10.500" r="2" /><path d="M5.800 16c.5-1.500 1.500-2.200 2.700-2.200s2.200.7 2.700 2.200M14 10h4M14 13.500h3" /></>,
  shield: <><path d="M12 3 5 5.800v5.400c0 4.600 3 7.900 7 9.800 4-1.900 7-5.200 7-9.800V5.800Z" /><path d="m9 12 2.200 2.200L15.500 10" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4.500 20.500c.8-4 3.800-6 7.500-6s6.700 2 7.500 6" /></>,
  users: <><circle cx="9" cy="8" r="3.500" /><path d="M2.500 20c.6-3.800 3-5.800 6.500-5.800s5.900 2 6.500 5.800" /><path d="M16 5a3.200 3.200 0 0 1 0 6.200M18 14.800c2 .8 3.2 2.500 3.500 5.200" /></>,
  gift: <><rect x="3.500" y="8" width="17" height="4" rx="1" /><path d="M5 12v7a1.500 1.500 0 0 0 1.500 1.500h11A1.500 1.500 0 0 0 19 19v-7M12 8v12.500" /><path d="M12 8C9 8 7 7 7 5.300a2 2 0 0 1 2-2C11 3.300 12 8 12 8Zm0 0c3 0 5-1 5-2.700a2 2 0 0 0-2-2C13 3.300 12 8 12 8Z" /></>,
  code: <path d="m8 7-5 5 5 5M16 7l5 5-5 5M13.500 5l-3 14" />,
  calendar: <><rect x="3.500" y="5" width="17" height="15.500" rx="2.500" /><path d="M8 3v4M16 3v4M3.500 10h17" /></>,
  chart: <><path d="M4 4v14a2 2 0 0 0 2 2h14" /><path d="m7.500 14.500 3.500-4 3 2.500 5-6" /></>,
  settings: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  help: <><circle cx="12" cy="12" r="8.500" /><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.3-1 .9-1 1.700M12 16.500h.01" /></>,
  logout: <><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4" /><path d="M15 8l4 4-4 4M19 12H9" /></>,
  download: <path d="M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 20h14" />,
  share: <><circle cx="18" cy="5.500" r="2.500" /><circle cx="6" cy="12" r="2.500" /><circle cx="18" cy="18.500" r="2.500" /><path d="m8.200 10.800 7.600-4.100M8.200 13.200l7.600 4.100" /></>,
  print: <><path d="M7 8V3.500h10V8" /><path d="M7 17H5a1.500 1.500 0 0 1-1.500-1.500V10A2 2 0 0 1 5.500 8h13a2 2 0 0 1 2 2v5.500A1.500 1.500 0 0 1 19 17h-2" /><path d="M7 14h10v6.500H7Z" /></>,
  receipt: <><path d="M5.500 3.500h13v17l-2.200-1.500-2.100 1.500-2.200-1.500-2.200 1.500-2.100-1.500-2.200 1.500Z" /><path d="M9 8.500h6M9 12.500h6" /></>,
  bank: <><path d="M3.500 9 12 4l8.500 5Z" /><path d="M6 12v5M10 12v5M14 12v5M18 12v5M3.500 20h17" /></>,
  filter: <path d="M4 5h16l-6.200 7.300V19l-3.600-1.800v-4.900Z" />,
  refresh: <><path d="M20 12a8 8 0 1 1-2.400-5.700" /><path d="M20 3.500V8h-4.500" /></>,
  external: <><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" /></>,
  trash: <path d="M4 7h16M9 7V4.500h6V7M6 7l1 12a1.500 1.500 0 0 0 1.500 1.500h7A1.500 1.500 0 0 0 17 19l1-12M10 11v5M14 11v5" />,
  edit: <><path d="M4 20h4L19 9a2.800 2.800 0 0 0-4-4L4 16Z" /><path d="m13.500 6.500 4 4" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.500 5.500l1.400 1.400M17.100 17.100l1.400 1.400M5.500 18.500l1.400-1.400M17.100 6.900l1.400-1.400" /></>,
  moon: <path d="M20.200 14.300A8.500 8.500 0 1 1 9.700 3.800a6.800 6.800 0 0 0 10.500 10.500Z" />,
  contrast: <><circle cx="12" cy="12" r="8.500" /><path d="M12 3.500a8.500 8.500 0 0 1 0 17Z" fill="currentColor" /></>,
  lock: <><rect x="4.500" y="10.500" width="15" height="10" rx="2.500" /><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3M12 14.500v2" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2.500" /><path d="m4 7.500 8 6 8-6" /></>,
  whatsapp: <><path d="M3.500 20.500 5 16.200A8.500 8.500 0 1 1 8 19.100Z" /><path d="M9 8.500c-.3 3 3.200 6.800 6.500 6.500l.5-1.600-2.200-1-1 1c-1.200-.5-2.200-1.500-2.700-2.700l1-1-1-2.200Z" /></>,
  server: <><rect x="4" y="4" width="16" height="7" rx="2" /><rect x="4" y="13" width="16" height="7" rx="2" /><path d="M8 7.500h.01M8 16.500h.01" /></>,
  tag: <><path d="M3.500 12V5A1.500 1.500 0 0 1 5 3.500h7l8.500 8.500-8.500 8.500Z" /><path d="M8 8h.01" /></>,
  cookie: <><path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5 3.4 3.4 0 0 1-4.3-4.2A3.4 3.4 0 0 1 12 3.5Z" /><path d="M9 9h.01M8.5 14.5h.01M12.5 12.5h.01M14 16.5h.01" /></>,
  scale: <><path d="M12 4v16M7 20h10M5 7h14" /><path d="m5 7-2.500 6a3 3 0 0 0 5 0Zm14 0-2.500 6a3 3 0 0 0 5 0Z" /></>,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export function Icon({
  name,
  size = 20,
  className,
  strokeWidth = 1.75,
  ...props
}: Omit<SVGProps<SVGSVGElement>, "name"> & {
  name: IconName;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
      className={cn("shrink-0", className)}
      {...props}
    >
      {PATHS[name]}
    </svg>
  );
}
