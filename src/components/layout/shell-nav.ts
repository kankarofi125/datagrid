export type ShellNavItem = {
  href: string;
  label: string;
  mono: string;
  group: string;
  exact?: boolean;
};

export function isShellNavActive(path: string, item: ShellNavItem) {
  return item.exact
    ? path === item.href
    : path === item.href || path.startsWith(`${item.href}/`);
}
