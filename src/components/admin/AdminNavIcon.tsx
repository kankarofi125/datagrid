import type { AdminNavIcon } from "@/components/admin/admin-nav";
import { Glyph, type GlyphName } from "@/components/ui/Glyph";
import { Icon, type IconName } from "@/components/ui/Icon";

/** A picture from the family where there is one, a working sign where there is not. */
const PICTURES: Partial<Record<AdminNavIcon, GlyphName>> = {
  overview: "home",
  analytics: "insights",
  transactions: "activity",
  disputes: "help",
  settings: "settings",
};

const SIGNS: Partial<Record<AdminNavIcon, IconName>> = {
  users: "users",
  plans: "tag",
  rails: "server",
};

export function AdminIcon({
  name,
  size = 20,
  lit = false,
  cut = "var(--forest)",
}: {
  name: AdminNavIcon;
  size?: number;
  /** The lit piece comes on where staff are. */
  lit?: boolean;
  /** Colour of what is behind it, for the cut-outs. */
  cut?: string;
}) {
  const picture = PICTURES[name];
  return picture ? (
    <Glyph name={picture} size={size} lit={lit} cut={cut} />
  ) : (
    <Icon name={SIGNS[name] ?? "grid"} size={size} strokeWidth={2} className="shrink-0" />
  );
}
