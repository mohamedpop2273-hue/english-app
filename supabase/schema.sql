-- ============================================================
-- English App — database schema (run once in Supabase → SQL Editor)
-- ============================================================

-- 1) PROFILES (one row per user, created automatically on sign-up)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  role text not null default 'learner' check (role in ('owner', 'learner')),
  level text check (level in ('A1','A2','B1','B2','C1')),
  daily_goal_min int not null default 10,
  streak int not null default 0,
  xp int not null default 0,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2) PLACEMENT RESULTS
create table if not exists public.placement_results (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  level text not null,
  scores_per_skill jsonb not null default '{}',
  taken_at timestamptz not null default now()
);

-- 3) LESSON PROGRESS (lessons + unit reviews)
create table if not exists public.lesson_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id text not null,
  status text not null default 'completed',
  score int not null default 0,
  completed_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

-- 4) ACTIVITY LOG (one row per user per day)
create table if not exists public.activity_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  minutes int not null default 0,
  xp int not null default 0,
  primary key (user_id, date)
);

-- ---------- Tables for later phases (created now so the schema matches the spec) ----------
create table if not exists public.units (
  id text primary key, level text not null, "order" int not null, title_en text, title_ar text
);
create table if not exists public.lessons (
  id text primary key, unit_id text references public.units(id) on delete cascade,
  "order" int not null, title_en text, title_ar text, content jsonb not null default '{}'
);
create table if not exists public.user_words (
  user_id uuid not null references auth.users(id) on delete cascade,
  word text not null, meaning_ar text, ease real not null default 2.5,
  interval_days int not null default 0, due_date date not null default current_date, reps int not null default 0,
  primary key (user_id, word)
);
create table if not exists public.speaking_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id text, target_text text, transcript text, score int, feedback jsonb, created_at timestamptz not null default now()
);
create table if not exists public.writing_submissions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id text, text text, corrected text, feedback jsonb, score int, created_at timestamptz not null default now()
);
create table if not exists public.conversations (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  scenario text, messages jsonb not null default '[]', feedback jsonb, created_at timestamptz not null default now()
);

-- ============================================================
-- SECURITY: each learner can only see and change their own data.
-- The owner can read everyone's data (for the owner dashboard later).
-- ============================================================
create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'owner');
$$;

alter table public.profiles enable row level security;
alter table public.placement_results enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.activity_log enable row level security;
alter table public.units enable row level security;
alter table public.lessons enable row level security;
alter table public.user_words enable row level security;
alter table public.speaking_attempts enable row level security;
alter table public.writing_submissions enable row level security;
alter table public.conversations enable row level security;

-- Table privileges for signed-in users (newer Supabase projects don't grant these automatically).
-- Row Level Security below still limits every user to their own rows.
grant usage on schema public to authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on
  public.placement_results, public.lesson_progress, public.activity_log,
  public.user_words, public.speaking_attempts, public.writing_submissions, public.conversations
  to authenticated;
grant select on public.units, public.lessons to authenticated;
grant usage on all sequences in schema public to authenticated;

-- profiles: read own (owner reads all); update own, but NOT the role column
drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select using (id = auth.uid() or public.is_owner());
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.profiles from authenticated, anon;
grant update (name, level, daily_goal_min, streak, xp) on public.profiles to authenticated;

-- per-user tables: full access to own rows; owner can read all
do $$
declare t text;
begin
  foreach t in array array['placement_results','lesson_progress','activity_log','user_words','speaking_attempts','writing_submissions','conversations']
  loop
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format('drop policy if exists "owner reads" on public.%I', t);
    execute format('create policy "owner reads" on public.%I for select using (public.is_owner())', t);
  end loop;
end $$;

-- content tables: everyone signed in can read
drop policy if exists "read content" on public.units;
create policy "read content" on public.units for select using (auth.role() = 'authenticated');
drop policy if exists "read content" on public.lessons;
create policy "read content" on public.lessons for select using (auth.role() = 'authenticated');
