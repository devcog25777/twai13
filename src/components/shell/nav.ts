import type { IconName } from "@/components/ui/Icon";

export interface NavItem {
  href: string;
  label: string;
  short: string;
  icon: IconName;
  group: "Command" | "Trade" | "Analyse" | "Operate";
}

export const NAV: NavItem[] = [
  { href: "/app", label: "Command Centre", short: "Command", icon: "hexagon", group: "Command" },
  { href: "/app/markets", label: "Markets", short: "Markets", icon: "candles", group: "Trade" },
  { href: "/app/paper", label: "Paper Trading", short: "Paper", icon: "ticket", group: "Trade" },
  { href: "/app/live", label: "Live Trading", short: "Live", icon: "bolt", group: "Trade" },
  { href: "/app/portfolio", label: "Portfolio", short: "Portfolio", icon: "pie", group: "Trade" },
  { href: "/app/strategies", label: "Strategies", short: "Strategies", icon: "branches", group: "Analyse" },
  { href: "/app/backtest", label: "Backtest", short: "Backtest", icon: "history", group: "Analyse" },
  { href: "/app/research", label: "Research", short: "Research", icon: "flask", group: "Analyse" },
  { href: "/app/risk", label: "Risk", short: "Risk", icon: "shield", group: "Operate" },
  { href: "/app/system", label: "System", short: "System", icon: "cpu", group: "Operate" },
  { href: "/app/settings", label: "Settings", short: "Settings", icon: "sliders", group: "Operate" },
];

export const MOBILE_PRIMARY = ["/app", "/app/markets", "/app/paper", "/app/portfolio"];

export function isActive(pathname: string, href: string): boolean {
  // The Command Centre is the /app index: active only on exactly /app.
  if (href === "/app") return pathname === "/app";
  return pathname === href || pathname.startsWith(href + "/");
}
