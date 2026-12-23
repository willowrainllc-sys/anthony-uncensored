-- Run in BOTH Supabase projects (Anthony + FreeChat), SQL Editor or CLI.
-- Idempotent; supersedes repo-fix 001_chat_sessions_rls.sql.
-- Durable per-user chat store while DATABASE_URL is broken/absent.

create extension if not exists pgcrypto;

create table if not exists public.chat_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text,
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists chat_sessions_user_updated_idx
  on public.chat_sessions (user_id, updated_at desc);

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists chat_sessions_touch on public.chat_sessions;
create trigger chat_sessions_touch
  before update on public.chat_sessions
  for each row execute function public.touch_updated_at();

alter table public.chat_sessions enable row level security;

-- Own rows only, per operation. No anon access at all.
drop policy if exists own_sessions on public.chat_sessions;
drop policy if exists chat_sessions_select_own on public.chat_sessions;
drop policy if exists chat_sessions_insert_own on public.chat_sessions;
drop policy if exists chat_sessions_update_own on public.chat_sessions;
drop policy if exists chat_sessions_delete_own on public.chat_sessions;

create policy chat_sessions_select_own on public.chat_sessions
  for select to authenticated using (auth.uid() = user_id);
create policy chat_sessions_insert_own on public.chat_sessions
  for insert to authenticated with check (auth.uid() = user_id);
create policy chat_sessions_update_own on public.chat_sessions
  for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy chat_sessions_delete_own on public.chat_sessions
  for delete to authenticated using (auth.uid() = user_id);

revoke all on public.chat_sessions from anon;
grant select, insert, update, delete on public.chat_sessions to authenticated;
