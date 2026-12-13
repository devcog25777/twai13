/** Public site navigation and the disclaimers every public page carries. */
export const PUBLIC_NAV = [
  { href: "/platform", label: "Platform" },
  { href: "/agents", label: "Monitors" },
  { href: "/markets", label: "Markets" },
  { href: "/risk-security", label: "Risk & security" },
  { href: "/faq", label: "FAQ" },
] as const;

export const FOOTER_NAV = [
  ...PUBLIC_NAV,
  { href: "/about", label: "About" },
  { href: "/legal", label: "Legal & risk disclosure" },
] as const;

export const DISCLAIMERS = [
  "Not investment advice.",
  "Backtest and paper results are hypothetical and don't guarantee future returns.",
  "Trading involves risk of loss.",
] as const;

export const MONITOR_NOTE = "Monitors watch TradingWave's systems. They don't place trades.";
