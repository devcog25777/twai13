import "server-only";
/**
 * Postgres implementation of LiveStore using the `postgres` package and DATABASE_URL
 * (Neon, Supabase, RDS…). Schema: db/migrations/*.sql, applied with `pnpm db:migrate`.
 */
import postgres from "postgres";
import { NonceUsedError, type AuditEntry, type AuditRow, type KillSwitchState, type LiveStore } from "./store";

type Sql = ReturnType<typeof postgres>;
let client: Sql | null = null;

function sql(): Sql {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("DATABASE_URL is not set");
  client ??= postgres(url, { max: 3, idle_timeout: 20, connect_timeout: 10, prepare: false, onnotice: () => {} });
  return client;
}

const json = (v: unknown) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));

export const postgresStore: LiveStore = {
  async insertAudit(e: AuditEntry) {
    try {
      const rows = await sql()`
        insert into live_orders_audit (user_id, action, status, request, broker_response, risk, order_id, confirm_nonce, message)
        values (${e.userId}, ${e.action}, ${e.status}, ${sql().json(json(e.request))}, ${sql().json(json(e.brokerResponse))},
                ${sql().json(json(e.risk))}, ${e.orderId ?? null}, ${e.confirmNonce ?? null}, ${e.message ?? null})
        returning id`;
      return Number(rows[0]!.id);
    } catch (err) {
      if ((err as { code?: string }).code === "23505") throw new NonceUsedError();
      throw err;
    }
  },
  async updateAudit(id, patch) {
    await sql()`
      update live_orders_audit set
        status = ${patch.status},
        broker_response = coalesce(${sql().json(json(patch.brokerResponse))}, broker_response),
        order_id = coalesce(${patch.orderId ?? null}, order_id),
        message = coalesce(${patch.message ?? null}, message)
      where id = ${id}`;
  },
  async countPlacedSince(userId, since) {
    const rows = await sql()`
      select count(*)::int as n from live_orders_audit
      where user_id = ${userId} and action = 'place' and status in ('ok', 'pending') and at >= ${since}`;
    return Number(rows[0]?.n ?? 0);
  },
  async getKillSwitch(): Promise<KillSwitchState> {
    const rows = await sql()`select kill_switch, updated_at, updated_by, reason from live_state where id = 1`;
    const r = rows[0];
    // No row means the migration did not run: treat as engaged (fail closed).
    if (!r) return { engaged: true, updatedAt: null, updatedBy: null, reason: "live_state is empty: run pnpm db:migrate" };
    return { engaged: Boolean(r.kill_switch), updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : null, updatedBy: r.updated_by ?? null, reason: r.reason ?? null };
  },
  async setKillSwitch(engaged, by, reason) {
    const rows = await sql()`
      insert into live_state (id, kill_switch, updated_at, updated_by, reason) values (1, ${engaged}, now(), ${by}, ${reason})
      on conflict (id) do update set kill_switch = excluded.kill_switch, updated_at = excluded.updated_at,
        updated_by = excluded.updated_by, reason = excluded.reason
      returning kill_switch, updated_at, updated_by, reason`;
    const r = rows[0]!;
    return { engaged: Boolean(r.kill_switch), updatedAt: new Date(r.updated_at).toISOString(), updatedBy: r.updated_by, reason: r.reason };
  },
  async recentAudit(userId, limit) {
    const rows = await sql()`
      select id, at, user_id, action, status, request, broker_response, risk, order_id, message
      from live_orders_audit where user_id = ${userId} or action = 'kill_switch'
      order by id desc limit ${Math.min(Math.max(1, limit), 500)}`;
    return rows.map(
      (r): AuditRow => ({
        id: Number(r.id),
        at: new Date(r.at).toISOString(),
        userId: r.user_id,
        action: r.action,
        status: r.status,
        request: r.request,
        brokerResponse: r.broker_response,
        risk: r.risk,
        orderId: r.order_id,
        message: r.message,
      }),
    );
  },
};
