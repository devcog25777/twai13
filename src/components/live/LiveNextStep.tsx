"use client";
import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";
import { AngelLogin } from "@/components/common/AngelLogin";
import { Skeleton } from "@/components/ui";
import type { LiveBlocker } from "@/lib/store/live";

/** The one next step that stands between the user and a live order. Never "unavailable". */
export function LiveNextStep({ blocker, compact = false }: { blocker: Exclude<LiveBlocker, null>; compact?: boolean }) {
  if (blocker.kind === "checking") return <Skeleton className="h-16 w-full" label="Checking live trading status" />;
  if (blocker.kind === "server")
    return (
      <div className="flex flex-col gap-2 text-sm" role="status">
        <p className="font-medium text-fg">Live orders are switched off on this server.</p>
        <p className="text-fg-secondary">
          Owner: add <code className="num text-fg">ANGEL_*</code> keys, <code className="num text-fg">DATABASE_URL</code> and set{" "}
          <code className="num text-fg">ANGEL_ENABLE_LIVE_ORDERS=true</code> on the server, run <code className="num text-fg">pnpm db:migrate</code>, then redeploy.
        </p>
        {blocker.missing.length ? (
          <p className="num text-[12px] text-fg-muted">Still missing: {blocker.missing.join(" · ")}</p>
        ) : null}
        {!compact ? (
          <p className="text-[12px] text-fg-muted">
            The checklist is in the README under &ldquo;Going live&rdquo;. Until then, practise the same flow in{" "}
            <Link href="/app/paper" className="link">Paper Trading</Link>.
          </p>
        ) : null}
      </div>
    );
  if (blocker.kind === "db")
    return (
      <div className="flex flex-col gap-1 text-sm" role="alert">
        <p className="font-medium text-loss">The audit database is unreachable, so live orders are blocked.</p>
        <p className="text-fg-secondary">Check <code className="num">DATABASE_URL</code> and that <code className="num">pnpm db:migrate</code> has run. {blocker.message}</p>
      </div>
    );
  if (blocker.kind === "login")
    return (
      <div className="flex flex-col gap-3 text-sm">
        <p className="text-fg-secondary">Log in to Angel One to trade live. Sessions end at midnight IST; your MPIN and TOTP are never stored.</p>
        {compact ? (
          <Link href="/app/settings#angel-login" className={buttonClass("primary", "sm", "self-start")}>Log in to Angel One</Link>
        ) : (
          <AngelLogin compact />
        )}
      </div>
    );
  if (blocker.kind === "not_allowed")
    return (
      <p className="text-sm text-fg-secondary" role="status">
        Angel One client <span className="num text-fg">{blocker.clientCode}</span> is not on this server&apos;s{" "}
        <code className="num">LIVE_ALLOWED_CLIENT_CODES</code> list. The owner can add it, or log in with the allowed client.
      </p>
    );
  return (
    <div className="flex flex-col gap-2 text-sm" role="status">
      <p className="font-medium text-loss">Kill switch engaged: new live orders are blocked.{blocker.reason ? ` Reason: ${blocker.reason}.` : ""}</p>
      <Link href="/app/risk#live-kill" className={buttonClass("outline", "sm", "self-start")}>Review in Risk</Link>
    </div>
  );
}
