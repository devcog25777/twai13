/**
 * Public copy, kept next to the facts in the codebase it describes.
 * TRUST RULES: no invented returns, stats, user counts, testimonials, logos or awards.
 */
import { AGENT_META, type AgentId } from "@/lib/agents";
import { DEFAULT_LIMITS, STALE_PRICE_MS } from "@/lib/paper/engine";

export const LIVE_LINE = "Live via Angel One, with order confirmation, server-side risk limits, a kill switch and an audit log.";

export const STAGES = [
  {
    n: "01",
    name: "Research",
    body: "Backtests and quant tools on real candles: Binance for crypto, your broker for NSE, BSE and MCX. Gemini can explain a finished backtest in plain language, and that is all it does.",
    href: "/app/research",
  },
  {
    n: "02",
    name: "Paper",
    body: "Crypto spot, long-only, in USDT. Simulated fills at live Binance prices, with the same risk checks on every order. Your book is saved in this browser.",
    href: "/app/paper",
  },
  {
    n: "03",
    name: "Live",
    body: `${LIVE_LINE} Orders go to your own broker account; broker secrets stay on the server.`,
    href: "/app/settings",
  },
] as const;

const MONITOR_BODY: Record<AgentId, string> = {
  market: "Watches the Binance price stream: connected, quiet or down, and how far behind it is.",
  strategy: "Counts the strategies saved in this browser and points you to a template when there are none.",
  backtest: "Reports when a backtest is running, finished or failed.",
  execution: "Shows whether a broker is configured and whether today's session is logged in.",
  risk: "Watches the paper book against the kill switch and the daily loss limit.",
  research: "Reports when a research study is running, finished or failed.",
  portfolio: "Marks paper positions to live prices and flags any without a fresh price.",
  system: "Checks every data connection and reconnects automatically.",
};

export const MONITORS = (Object.keys(AGENT_META) as AgentId[]).map((id) => ({ id, name: AGENT_META[id].name, body: MONITOR_BODY[id] }));

export const MARKETS = [
  {
    market: "Indian equities and commodities",
    venues: "NSE · BSE · MCX (front-month futures)",
    source: "Your broker: Angel One SmartAPI or Zerodha Kite Connect",
    note: "Quotes, candles and holdings. Needs a broker login each day.",
  },
  {
    market: "Crypto spot",
    venues: "Binance spot pairs quoted in USDT",
    source: "Binance public market data (WebSocket and REST)",
    note: "Live prices, no keys needed. Paper trading runs here.",
  },
  {
    market: "FX reference rates",
    venues: "Major currency pairs",
    source: "European Central Bank via Frankfurter",
    note: "Daily reference fixing. For context only, not tradable.",
  },
] as const;

const usdt = (n: number) => `${n.toLocaleString("en-IN")} USDT`;

export const RISK_CONTROLS = [
  { name: "Kill switch", body: "One switch blocks every new order and cancels open ones." },
  { name: "Daily loss limit", body: `New buys pause once the day's realised loss reaches the limit (default ${usdt(DEFAULT_LIMITS.maxDailyLoss)}). Closing a position is always allowed.` },
  { name: "Order notional limit", body: `Any single order above the limit is rejected (default ${usdt(DEFAULT_LIMITS.maxOrderNotional)}).` },
  { name: "Position notional limit", body: `A position, counting open buy orders, can't grow past the limit (default ${usdt(DEFAULT_LIMITS.maxPositionNotional)}).` },
  { name: "Stale-price rejection", body: `Market orders are rejected when the last price is older than ${STALE_PRICE_MS / 1000} seconds.` },
] as const;

export const BROKERS = [
  { name: "Angel One SmartAPI", body: "NSE, BSE and MCX quotes, candles and holdings. You sign in daily with client ID, MPIN and TOTP; sessions end at midnight IST. Live orders route here." },
  { name: "Zerodha Kite Connect", body: "NSE, BSE and MCX quotes, candles and holdings through your own Kite Connect app (Zerodha charges for data). Tokens expire daily at 06:00 IST." },
] as const;

export const FACTS = [
  "Paper trading is crypto only: spot, long-only, in USDT.",
  "Indian market data needs a broker login every day.",
  "Your strategies, paper book and settings are saved in your browser. There is no TradingWave database.",
  "Gemini only explains backtests. It doesn't pick trades.",
  "Broker API keys and session secrets stay on the server and are never sent to the browser.",
] as const;
