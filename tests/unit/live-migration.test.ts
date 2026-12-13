import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";

// Runs the real migration on an in-process Postgres (PGlite) to check the schema and constraints.
describe("db/migrations/001_live_trading.sql", () => {
  it("creates the audit log and kill switch with a single-use nonce", async () => {
    const db = new PGlite();
    const sql = readFileSync(join(process.cwd(), "db/migrations/001_live_trading.sql"), "utf8");
    await db.exec(sql);
    await db.exec(sql); // idempotent

    const state = await db.query<{ kill_switch: boolean }>("select kill_switch from live_state where id = 1");
    expect(state.rows).toEqual([{ kill_switch: false }]);

    await db.query("insert into live_orders_audit (user_id, action, status, confirm_nonce, request) values ('A1', 'place', 'pending', 'n1', '{}'::jsonb)");
    await expect(db.query("insert into live_orders_audit (user_id, action, status, confirm_nonce) values ('A1', 'place', 'pending', 'n1')")).rejects.toMatchObject({ code: "23505" });
    await expect(db.query("insert into live_orders_audit (user_id, action, status) values ('A1', 'buy', 'ok')")).rejects.toThrow();
    await expect(db.query("insert into live_state (id) values (2)")).rejects.toThrow();
    await db.close();
  }, 30_000);
});
