# TradingWave AI (TWAI)

**Calm, precise algo trading for Indian and crypto markets: research, paper trading and live through your own broker.**

Design system: **Still Water** (ink neutrals, one Tide accent for action and focus, Newsreader / Geist / Geist Mono) · Themes: **Dark + Light** · Stack: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Zustand, TradingView Lightweight Charts.

Public site (route group `src/app/(marketing)`): `/`, `/platform`, `/agents` (monitors), `/markets`, `/risk-security`, `/about`, `/faq`, `/legal`.
The app lives under `/app` (`src/app/app`). Old paths (`/paper`, `/settings`, `/markets/:symbol`, …) redirect permanently to `/app/*`.

**The Wave** (`src/components/wave/TheWave.tsx`, geometry and status in `src/lib/wave.ts`) draws Research → Strategy → Backtest → Risk → Paper Execution as one line whose shape comes from real status (`useAgentInputs`).

Monitors (`src/lib/agents.ts`) derive their status from real subsystem health. Monitors watch TradingWave's systems. They don't place trades.

## Modules and routes

| Route | Module | Monitor | Data source |
|---|---|---|---|
| `/app` | Command Centre (The Wave, stages, monitors, sessions, watchlist, connectivity) | — | All of the below |
| `/app/markets`, `/markets/[symbol]` | Crypto, FX, India (NSE/BSE/MCX) boards and symbol charts | Market Data monitor | Binance WebSocket + REST, ECB via Frankfurter, Angel One SmartAPI or Zerodha Kite Connect |
| `/app/strategies` | Rule-based strategy builder with templates | Strategy monitor | Local store |
| `/app/backtest` | Historical simulation engine with metrics | Backtest monitor | Binance klines / Kite historical |
| `/app/paper` | Paper trading: order ticket, blotter, account | Execution monitor | Local paper engine on live prices |
| `/app/live` | Live trading (NSE/BSE via Angel One): ticket with two-step confirmation, order book, positions, kill-switch status | — | Angel One SmartAPI orders, Postgres audit log |
| `/app/portfolio` | Paper book + broker holdings | Portfolio monitor | Paper store, Angel One / Kite holdings |
| `/app/risk` | Live kill switch, live limits and audit log; paper exposure, limits and rejections | Risk monitor | Postgres + paper book + live prices |
| `/app/research` | Indicator studies and quantitative research | Research monitor | Binance klines |
| `/app/system` | Feed health, latency, reconnects, recovery | System monitor | Health store |
| `/app/settings` | Theme, broker connection, preferences | — | `/api/status` |

Server APIs (`src/app/api`): `broker/angel/{login,logout,quote,historical,instruments,portfolio,positions,orders,orders/preview}`, `live/{state,kill-switch,audit}`, `broker/kite/{login,callback,logout,quote,historical,instruments,portfolio,orders}`, `explain` (optional Gemini plain-language backtest explanation), `status` (booleans only, never key material).

## Getting started

```bash
pnpm install
cp .env.example .env.local   # fill in only what you use
pnpm dev                     # http://localhost:3000
```

Crypto (Binance) and FX (ECB) work with **no keys**.

India markets (NSE, BSE, MCX) come from your own broker API, whichever is connected:

- **Angel One SmartAPI (free, includes market data):** create an app at smartapi.angelbroking.com, enable TOTP, set `ANGEL_API_KEY` and `SESSION_SECRET`, then sign in daily in Settings with client ID, MPIN and TOTP. Quotes poll every 5 s (SmartAPI allows 1 quote request/s, 50 symbols each); candles and holdings included. Instruments resolve from Angel's public instrument master, including MCX front-month futures.
- **Zerodha Kite Connect (₹500/month for data):** set its redirect URL to `<origin>/api/broker/kite/callback`. Live order placement through Kite is **not available yet**: that path has no confirmation, risk limits, kill switch or audit log, so it is hard-wired off (`KITE_LIVE_SAFEGUARDS_WIRED = false`) and `KITE_ENABLE_LIVE_ORDERS` alone cannot turn it on.

A connected broker takes priority; with both connected, Angel One feeds the India boards.

## Scripts

| Command | What it does |
|---|---|
| `pnpm dev` / `pnpm build` / `pnpm start` | Develop, build, serve |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm lint` | ESLint (next/core-web-vitals) |
| `pnpm test` | Vitest unit tests (indicators, backtest, paper engine, sessions, Kite, agents, formatting, WCAG contrast of every token pair) |
| `pnpm test:e2e` | Playwright: every route × dark/light × mobile/tablet/laptop/desktop-XL, axe WCAG 2.2 AA scan, overflow check, screenshots |
| `pnpm db:migrate` | Applies `db/migrations/*.sql` to `DATABASE_URL` (live audit log + kill switch) |
| `pnpm check:feeds` | Pings the real public feeds and reports HTTP status and latency |

CI (`.github/workflows/ci.yml`) runs typecheck, lint, unit tests, build and the e2e suite on every push and PR, and uploads the Playwright report with screenshots of both themes. `deploy.yml` deploys `main` to Vercel (region `bom1`, Mumbai) once the repo has `VERCEL_TOKEN`, `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` secrets.

## Still Water design system

- **Palette:** ink neutrals (dark bg `#0C0E11`, warm light bg `#F5F3EE`), one accent, **Tide** (muted teal), used only for action and focus. Gains and losses in desaturated green and red, always with +/− signs.
- **Tokens:** `src/styles/tokens.css` defines every colour as an `R G B` triplet under `[data-theme="dark"]` and `[data-theme="light"]`: surfaces, text, borders, accent, gain/loss/caution/info/neutral, radii, motion, layout. `tailwind.config.ts` maps them to utilities (`bg-accent`, `text-gain`, `text-loss`…), so components never hard-code colour.
- **Typography:** Newsreader (serif, public headlines), Geist (UI), Geist Mono with tabular numerals (all figures) via `next/font`.
- **Layout:** ruled lists and tables with hierarchy; no glows, gradients or card grids.
- **Theme management:** `next-themes` on `data-theme`, persisted; charts re-theme through `useChartTheme`.
- **Primitives:** `src/components/ui` (Badge, Button, Card, Dropdown, Field, Icon, Modal, PriceCell, Skeleton, StateView, StatusDot, Table, Tabs, Toast, Tooltip).
- **States:** `StateView` and `BrokerGate` render loading, empty, disconnected, error, not-configured and permission-denied states. Timestamps carry an "as of" (`AsOf`) so stale data is never shown as live.
- **Responsive:** sidebar on laptop/desktop, collapsible on tablet, bottom navigation on mobile (`MobileNav`).
- **Accessibility:** WCAG 2.2 AA contrast enforced by unit tests on every text/surface pair; axe scans in e2e; visible focus rings; `prefers-reduced-motion` respected.

## Honesty rules (no dummy data)

- No fake prices, feeds, fills or monitor activity. No invented returns, user counts, testimonials, logos or awards on the public site. Every number comes from Binance, the ECB, Zerodha Kite, or the user's own paper book.
- A feed is only shown as *live* when its socket is actually delivering messages; otherwise it shows *connecting*, *stale*, or *disconnected*.
- Paper fills use the last real price; they are labelled as paper everywhere.

## Limitations

- `api.binance.com` returns HTTP 451 from some regions (including US-hosted servers); the app falls back to `data-api.binance.vision` automatically.
- Live India data needs your own Angel One SmartAPI app (free) or Kite Connect subscription, plus a daily sign-in. Live orders go through Angel One (NSE/BSE cash, with risk limits, confirmation, kill switch and audit log) and are off until the server is set up as described in "Going live". Kite order placement exists but has none of those controls; keep `KITE_ENABLE_LIVE_ORDERS=false`.
- Live risk checks use Angel One's position book for today's P&L. If a position has no price, new positions are blocked until it does.
- The order rate limit (5/s, 100/min per client) is in memory per server instance; on multi-instance hosts add a shared store.
- Angel One quotes refresh by REST polling (5 s); its WebSocket 2.0 stream is not wired in yet.
- Strategies, settings and the paper book persist in the browser (localStorage); there is no server database yet.
- The Gemini explanation is optional and only appears when `GEMINI_API_KEY` is set.
- The app uses server API routes, so it needs a Node host (Vercel, Render, a VM); GitHub Pages can only serve static files and cannot run it.

## Going live (Angel One)

Live trading is built and fails closed: it is **off by default** (`ANGEL_ENABLE_LIVE_ORDERS` must be exactly `true`). Until every step below is done and the audit database answers, the app labels Live "Not available yet" (nav, Command Centre, `/app/live`), public pages say "not available yet", and every order route answers `403 live_disabled`.

1. **Angel One SmartAPI app.** At [smartapi.angelbroking.com](https://smartapi.angelbroking.com/) create an app for your client ID and enable TOTP on the account. Copy the API key into `ANGEL_API_KEY`.
2. **Static IP (SEBI).** Under SEBI's retail algo framework, Angel One validates the source IP of place, modify and cancel requests against the static IP registered on your SmartAPI app ("the API request will be processed successfully only if the source IP matches", SmartAPI Orders docs). Serverless hosts change IPs: run on a VM or host with a fixed egress IP (or a static-IP proxy), register that IP on the app, and set `ANGEL_STATIC_IP` to it. Confirm the current SEBI and Angel One requirements (order-rate thresholds, algo registration) before trading.
3. **Database.** Create a free Postgres on [Neon](https://neon.tech) (or any Postgres). Set `DATABASE_URL` to its connection string with `?sslmode=require`, then run `DATABASE_URL=… pnpm db:migrate` once. This creates `live_orders_audit` and `live_state` (kill switch, released by default).
4. **Server env** (never in the browser; see `.env.example`):
   - `ANGEL_API_KEY`, `SESSION_SECRET` (32+ random characters), `DATABASE_URL`
   - `ANGEL_ENABLE_LIVE_ORDERS=true`
   - `LIVE_ALLOWED_CLIENT_CODES=<your client code>` (recommended)
   - optional limits: `LIVE_MAX_ORDER_VALUE_INR` (25000), `LIVE_MAX_POSITION_VALUE_INR` (100000), `LIVE_MAX_DAILY_LOSS_INR` (5000), `LIVE_MAX_ORDERS_PER_DAY` (50), `LIVE_MAX_QUANTITY` (10000), `LIVE_MAX_PRICE_DEVIATION` (0.2), `LIVE_ALLOWED_EXCHANGES` (NSE,BSE), `LIVE_ALLOWED_PRODUCTS` (DELIVERY,INTRADAY)
5. **Deploy, log in, test small.** Redeploy, sign in to Angel One in Settings (client ID, MPIN, TOTP), open `/app/live`, and place a one-share limit order far from the market. Check it in the order book, the Angel One app and the audit log in `/app/risk`, then cancel it. Engage and release the kill switch once.

How a live order flows: the ticket calls `POST /api/broker/angel/orders/preview`, which resolves the instrument from Angel's master, reads positions and the last price, runs the risk checks (`src/lib/live/risk.ts`), writes an audit row and returns a 60-second HMAC token bound to the exact order fields and client. The confirmation modal shows symbol, side, quantity, type, price, estimated value and account; **Place live order** sends the order with that token to `POST /api/broker/angel/orders`, which verifies the token, re-checks the kill switch and limits, claims the token once in the audit log (if that write fails, nothing is sent) and only then calls SmartAPI `placeOrder`. The session JWT stays in the sealed cookie (AES-256-GCM bound per broker, httpOnly, Secure, SameSite=Strict, Path=/api); it is never returned in JSON, never stored client-side and never handed to a browser WebSocket.

## Disclaimer

TradingWave is software, not investment advice. Trading carries risk of loss. Live order placement is your responsibility and is disabled by default. Past or hypothetical (backtest and paper) results do not guarantee future returns.
