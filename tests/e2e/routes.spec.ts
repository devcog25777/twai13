import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PUBLIC = ["/", "/platform", "/agents", "/markets", "/risk-security", "/about", "/faq", "/legal"];
const APP = ["/app", "/app/markets", "/app/paper", "/app/live", "/app/markets/nse-RELIANCE", "/app/portfolio", "/app/strategies", "/app/backtest", "/app/research", "/app/risk", "/app/system", "/app/settings"];
const ROUTES = [...PUBLIC, ...APP];
const THEMES = ["dark", "light"] as const;

for (const theme of THEMES) {
  test.describe(`${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
    });

    for (const route of ROUTES) {
      test(`${route} renders, has no horizontal overflow, passes WCAG 2.2 AA`, async ({ page }, info) => {
        const errors: string[] = [];
        page.on("pageerror", (e) => errors.push(e.message));
        await page.goto(route);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await expect(page.locator("main")).toBeVisible();

        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, "page scrolls horizontally").toBeLessThanOrEqual(1);

        const axe = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(axe.violations.map((v) => `${v.id}: ${v.help} @ ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
        expect(errors).toEqual([]);

        await page.screenshot({ path: info.outputPath(`${theme}${route.replace(/\//g, "_") || "_home"}.png`), fullPage: true });
      });
    }
  });
}

test("theme toggle switches and persists", async ({ page }) => {
  await page.goto("/");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: /switch to light theme/i }).first().click();
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");
});

test("old app paths redirect permanently to /app", async ({ request }) => {
  for (const [from, to] of [["/paper", "/app/paper"], ["/settings", "/app/settings"], ["/markets/crypto-BTCUSDT", "/app/markets/crypto-BTCUSDT"]] as const) {
    const res = await request.get(from, { maxRedirects: 0 });
    expect(res.status(), from).toBe(308);
    expect(new URL(res.headers()["location"] ?? "", "http://x").pathname, from).toBe(to);
  }
  const pub = await request.get("/markets", { maxRedirects: 0 });
  expect(pub.status(), "public /markets stays a page").toBe(200);
});

test("status API reports configuration without exposing secrets", async ({ request }) => {
  const res = await request.get("/api/status");
  expect(res.ok()).toBeTruthy();
  const body = await res.text();
  expect(body).not.toMatch(/KITE_API_SECRET|GEMINI_API_KEY|SESSION_SECRET=/);
});

test("live order routes fail closed until the server is set up", async ({ request }) => {
  const state = await (await request.get("/api/live/state")).json();
  expect(state.enabled).toBe(false);
  expect(state.missing).toContain("ANGEL_ENABLE_LIVE_ORDERS=true");
  expect(JSON.stringify(state)).not.toMatch(/postgres:\/\/|SESSION_SECRET=/);
  const order = { exchange: "NSE", symbol: "SBIN", side: "BUY", orderType: "LIMIT", product: "DELIVERY", quantity: 1, price: 1 };
  for (const [method, url, data] of [
    ["get", "/api/broker/angel/orders", undefined],
    ["post", "/api/broker/angel/orders", { order, confirmation: "v1.1.x.y" }],
    ["delete", "/api/broker/angel/orders?orderid=1", undefined],
    ["post", "/api/broker/angel/orders/preview", { order }],
    ["post", "/api/live/kill-switch", { engaged: true, confirm: "ENGAGE" }],
    ["get", "/api/live/audit", undefined],
  ] as const) {
    const res = await request[method](url, data ? { data } : undefined);
    expect(res.status(), `${method} ${url}`).toBe(403);
    expect((await res.json()).error.code, `${method} ${url}`).toBe("live_disabled");
  }
});

test("live page shows the owner's next step, not marketing copy", async ({ page }) => {
  await page.goto("/app/live");
  await expect(page.locator("main").getByText("Not available yet", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Live orders are switched off on this server.").first()).toBeVisible();
  await expect(page.getByText(/ANGEL_ENABLE_LIVE_ORDERS=true/).first()).toBeVisible();
});
