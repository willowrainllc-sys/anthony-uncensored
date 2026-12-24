-- Additive, idempotent. Run per app project (ASI / Anthony / FreeChat
-- each own DB; never share rows across apps). Service-role only:
-- RLS on, no anon/authenticated policies — server code is the gate,
-- owner_key = session ownerKey ("supabase:<uuid>" / ASI owner id).
create extension if not exists pgcrypto;
create table if not exists public.agent_tasks (
  id uuid primary key default gen_random_uuid(),
  owner_key text not null,
  title text not null,
  tool text not null,
  args jsonb not null default '{}'::jsonb,
  args_hash text not null,
  read_only boolean not null default false,
  status text not null check (status in
    ('queued','running','needs_approval','done','failed','denied','expired')),
  result jsonb, error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists agent_tasks_owner_idx
  on public.agent_tasks (owner_key, created_at desc);
create index if not exists agent_tasks_pending_idx
  on public.agent_tasks (owner_key, status) where status='needs_approval';
alter table public.agent_tasks enable row level security;
revoke all on public.agent_tasks from anon, authenticated;
-- Claim-once guard for Allow (two taps / two instances run once):
-- update public.agent_tasks set status='running', decided_at=now()
--  where id=$1 and owner_key=$2 and status='needs_approval'
--  returning *;  -- zero rows = already decided, run nothing.
