-- OPTIONAL, run in both projects only when moving billing/connector
-- storage off Drizzle/Postgres. RLS enabled with NO policies: anon and
-- authenticated roles get nothing; only the service-role key (server
-- only, SUPABASE_SERVICE_ROLE_KEY) can read/write. This unblocks the
-- signed-in connector-grant and subscription stores while DATABASE_URL
-- is broken — but the billing.ts / connectors-vault.ts code must be
-- repointed at these tables in a follow-on patch; tables alone change
-- nothing. owner_key matches AppSession.ownerKey ("supabase:<uuid>").

create table if not exists public.app_purchases (
  id uuid primary key default gen_random_uuid(),
  owner_key text not null,
  type text not null default 'subscription',
  status text not null,
  stripe_customer_id text,
  stripe_subscription_id text,
  current_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists app_purchases_owner_idx
  on public.app_purchases (owner_key, type, status);
alter table public.app_purchases enable row level security;
revoke all on public.app_purchases from anon, authenticated;

create table if not exists public.user_connector_grants (
  id uuid primary key default gen_random_uuid(),
  owner_key text not null,
  provider text not null,
  -- Encrypted token material only (existing vault encryption); never raw.
  encrypted_payload text not null,
  scopes text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_key, provider)
);
alter table public.user_connector_grants enable row level security;
revoke all on public.user_connector_grants from anon, authenticated;
