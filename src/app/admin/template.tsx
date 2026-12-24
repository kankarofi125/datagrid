/**
 * Kept although it adds nothing itself: a template is what makes `loading.tsx`
 * show on every navigation, not only the first. Entrances belong to the page
 * content (`.rise`), or the loading placeholder would use them up.
 */
export default function AdminRouteTemplate({ children }: { children: React.ReactNode }) {
  return children;
}
