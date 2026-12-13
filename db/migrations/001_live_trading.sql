-- Live trading through Angel One: audit log and kill switch.
-- Apply with: pnpm db:migrate   (reads DATABASE_URL)

create table if not exists live_orders_audit (
  id              bigserial primary key,
  at              timestamptz not null default now(),
  user_id         text not null,                -- Angel One client code
  broker          text not null default 'angel',
  action          text not null check (action in ('preview', 'place', 'cancel', 'reject', 'kill_switch')),
  status          text not null check (status in ('ok', 'pending', 'rejected', 'error')),
  request         jsonb,
  broker_response jsonb,
  risk            jsonb,
  order_id        text,
  confirm_nonce   text unique,                  -- one confirmation token = at most one order
  message         text
);

create index if not exists live_orders_audit_user_at on live_orders_audit (user_id, at desc);
create index if not exists live_orders_audit_action_at on live_orders_audit (action, at desc);

create table if not exists live_state (
  id          smallint primary key default 1 check (id = 1),
  kill_switch boolean not null default false,
  updated_at  timestamptz not null default now(),
  updated_by  text,
  reason      text
);

insert into live_state (id, kill_switch, updated_by, reason)
values (1, false, 'migration', 'initial state')
on conflict (id) do nothing;
