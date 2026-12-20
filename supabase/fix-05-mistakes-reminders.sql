-- ============================================================
-- fix-05: "My mistakes" and daily reminders.
-- Run in Supabase → SQL Editor AFTER fix-04. Safe to run again.
-- Only ADDS two new tables. Nothing existing is changed or deleted.
-- ============================================================

-- 1) My mistakes: questions a learner got wrong, with when they come back.
--    The question itself is not stored, only its place in the course ("a1-u1-l2:quiz:3").
create table if not exists public.user_mistakes (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null check (char_length(key) between 5 and 80),
  lesson_id text not null check (char_length(lesson_id) <= 40),
  due_date date not null default current_date,
  interval_days int not null default 0 check (interval_days between 0 and 365),
  streak int not null default 0 check (streak between 0 and 10),
  lapses int not null default 0 check (lapses >= 0),
  mastered boolean not null default false,
  last_reviewed timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, key)
);
create index if not exists user_mistakes_due_idx on public.user_mistakes (user_id, due_date);

alter table public.user_mistakes enable row level security;
drop policy if exists "own rows" on public.user_mistakes;
create policy "own rows" on public.user_mistakes
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.user_mistakes to authenticated;

-- 2) Daily reminder: the notification address of each phone that turned reminders on.
--    Read only by the server (service role) when it sends the evening reminder.
create table if not exists public.push_subscriptions (
  endpoint text primary key check (char_length(endpoint) between 10 and 1000),
  user_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
drop policy if exists "own rows" on public.push_subscriptions;
create policy "own rows" on public.push_subscriptions
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- Check: both tables should appear in the result.
select table_name from information_schema.tables
 where table_schema = 'public' and table_name in ('user_mistakes', 'push_subscriptions');
