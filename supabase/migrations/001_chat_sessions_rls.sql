create table if not exists public.chat_sessions(id uuid primary key default gen_random_uuid(),user_id uuid not null default auth.uid(),title text,messages jsonb not null default '[]',created_at timestamptz default now(),updated_at timestamptz default now());
alter table public.chat_sessions enable row level security;
drop policy if exists own_sessions on public.chat_sessions;
create policy own_sessions on public.chat_sessions for all using(auth.uid()=user_id) with check(auth.uid()=user_id);
