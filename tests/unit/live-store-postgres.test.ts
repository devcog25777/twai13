import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NonceUsedError, type LiveStore } from "@/lib/live/store";

// The real postgres store and migrate script against an in-process Postgres (PGlite over a socket).
const PORT = 56000 + Math.floor(Math.random() * 2000);
let db: PGlite;
let server: PGLiteSocketServer;
let store: LiveStore;

beforeAll(async () => {
  db = new PGlite();
  server = new PGLiteSocketServer({ db, port: PORT, host: "127.0.0.1", maxConnections: 8 });
  await server.start();
  process.env.DATABASE_URL = `postgres://postgres:postgres@127.0.0.1:${PORT}/postgres?sslmode=disable`;
  const { stdout } = await promisify(execFile)("node", ["scripts/migrate.mjs"], { env: { ...process.env } });
  expect(stdout).toContain("applied 001_live_trading.sql");
  const again = await promisify(execFile)("node", ["scripts/migrate.mjs"], { env: { ...process.env } });
  expect(again.stdout).toContain("up to date");
  store = (await import("@/lib/live/store-postgres")).postgresStore;
}, 60_000);

afterAll(async () => {
  await server?.stop();
  await db?.close();
  delete process.env.DATABASE_URL;
});

describe("postgresStore", () => {
  it("reads and persists the kill switch", async () => {
    expect((await store.getKillSwitch()).engaged).toBe(false);
    const s = await store.setKillSwitch(true, "A1", "test");
    expect(s).toMatchObject({ engaged: true, updatedBy: "A1", reason: "test" });
    expect((await store.getKillSwitch()).engaged).toBe(true);
    await store.setKillSwitch(false, "A1", null);
  }, 30_000);

  it("writes audit rows, claims nonces once, counts today's orders", async () => {
    const id = await store.insertAudit({ userId: "A1", action: "place", status: "pending", request: { q: 1 }, risk: null, confirmNonce: "nonce-1" });
    await expect(store.insertAudit({ userId: "A1", action: "place", status: "pending", confirmNonce: "nonce-1" })).rejects.toBeInstanceOf(NonceUsedError);
    await store.updateAudit(id, { status: "ok", orderId: "OID9", brokerResponse: { orderid: "OID9" } });
    await store.insertAudit({ userId: "A1", action: "preview", status: "ok" });
    await store.insertAudit({ userId: "B2", action: "place", status: "ok" });
    expect(await store.countPlacedSince("A1", new Date(Date.now() - 3600_000))).toBe(1);
    const rows = await store.recentAudit("A1", 100);
    expect(rows.find((r) => r.id === id)).toMatchObject({ action: "place", status: "ok", orderId: "OID9", brokerResponse: { orderid: "OID9" }, request: { q: 1 } });
    expect(rows.some((r) => r.userId === "B2")).toBe(false);
    expect(rows.some((r) => r.action === "kill_switch")).toBe(false);
  }, 30_000);
});
