-- ============================================================
-- fix-06: ALL-IN-ONE. Adds everything from fix-02, fix-04 and fix-05 in one go.
-- Safe to run more than once. Nothing existing is deleted.
-- Run in Supabase → SQL Editor: click in the editor, Ctrl+A, Ctrl+V, then Run.
-- At the end you get a checklist: every row should say ok = true.
-- ============================================================

-- ################ fix-02-phase2.sql ################
-- ============================================================
-- Phase 2 — data integrity, attempt history, owner dashboard
-- Run once in Supabase → SQL Editor (safe to run again).
-- Nothing here deletes existing progress.
-- ============================================================

-- 1) One row per finished lesson or unit review.
--    The id is created by the app, so pressing "Continue" twice or retrying
--    after a network error can never count the same lesson twice.
create table if not exists public.lesson_completions (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id text not null,
  score int not null check (score between 0 and 100),
  xp int not null check (xp >= 0),
  active_seconds int not null check (active_seconds >= 0),
  local_date date not null,
  created_at timestamptz not null default now()
);
create index if not exists lesson_completions_user_idx on public.lesson_completions (user_id, created_at desc);

-- 2) One row per answer (attempt-level results).
create table if not exists public.attempt_results (
  id bigint generated always as identity primary key,
  completion_id uuid not null references public.lesson_completions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id text not null,
  activity text not null check (activity in ('reading','listening','dictation','grammar','quiz','review','speaking')),
  item_index int not null check (item_index >= 0),
  correct boolean,
  score int check (score between 0 and 100),
  duration_sec int check (duration_sec >= 0),
  created_at timestamptz not null default now()
);
create index if not exists attempt_results_user_idx on public.attempt_results (user_id, created_at desc);

alter table public.lesson_completions enable row level security;
alter table public.attempt_results enable row level security;
grant select on public.lesson_completions, public.attempt_results to authenticated;

do $$
declare t text;
begin
  foreach t in array array['lesson_completions','attempt_results']
  loop
    execute format('drop policy if exists "own rows read" on public.%I', t);
    execute format('create policy "own rows read" on public.%I for select using (user_id = auth.uid())', t);
    execute format('drop policy if exists "owner reads" on public.%I', t);
    execute format('create policy "owner reads" on public.%I for select using (public.is_owner())', t);
  end loop;
end $$;

-- 3) Learners can no longer write progress, XP or streak directly.
--    All of that now goes through complete_lesson() below.
revoke insert, update, delete on public.lesson_progress, public.activity_log, public.speaking_attempts from authenticated, anon;
revoke update on public.profiles from authenticated, anon;
grant update (name, level, daily_goal_min) on public.profiles to authenticated;

-- 4) Internal helper: the saved state after a completion (not callable by users).
create or replace function public._lesson_state(p_uid uuid, p_lesson_id text, p_date date)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'progress', (select to_jsonb(x) from (select lesson_id, status, score, completed_at
                  from public.lesson_progress where user_id = p_uid and lesson_id = p_lesson_id) x),
    'day',      (select to_jsonb(x) from (select date, minutes, xp
                  from public.activity_log where user_id = p_uid and date = p_date) x),
    'xp',       (select xp from public.profiles where id = p_uid),
    'streak',   (select streak from public.profiles where id = p_uid)
  );
$$;
revoke execute on function public._lesson_state(uuid, text, date) from public, anon, authenticated;

-- 5) complete_lesson(): validates and saves a finished lesson/review in ONE transaction.
--    Score and XP are calculated here from the answers, not trusted from the app.
create or replace function public.complete_lesson(
  p_completion_id uuid,
  p_lesson_id text,
  p_local_date date,
  p_active_seconds int,
  p_results jsonb,
  p_speaking jsonb default '[]'::jsonb
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_is_review boolean;
  v_date date;
  v_seconds int;
  v_minutes int;
  v_total int;
  v_correct int;
  v_spoken int;
  v_score int;
  v_xp int;
  v_streak int := 0;
  v_day date;
  v_act text;
  v_existing public.lesson_completions%rowtype;
  r jsonb;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  -- Same completion sent twice (double tap / retry): return what was saved, add nothing.
  select * into v_existing from public.lesson_completions where id = p_completion_id;
  if found then
    if v_existing.user_id <> v_uid then
      raise exception 'Invalid completion id' using errcode = '22023';
    end if;
    return public._lesson_state(v_uid, v_existing.lesson_id, v_existing.local_date)
      || jsonb_build_object('score', v_existing.score, 'xp_gained', v_existing.xp, 'duplicate', true);
  end if;

  -- Validate the lesson id (e.g. a1-u1-l3 or a1-u1-review)
  if p_lesson_id is null or p_lesson_id !~ '^(a1|a2|b1|b2|c1)-u[0-9]{1,2}(-l[0-9]{1,2}|-review)$' then
    raise exception 'Unknown lesson' using errcode = '22023';
  end if;
  v_is_review := p_lesson_id like '%-review';

  -- Validate the answers
  if p_results is null or jsonb_typeof(p_results) <> 'array'
     or jsonb_array_length(p_results) = 0 or jsonb_array_length(p_results) > 60 then
    raise exception 'Invalid results' using errcode = '22023';
  end if;
  if p_speaking is null or jsonb_typeof(p_speaking) <> 'array' or jsonb_array_length(p_speaking) > 30 then
    raise exception 'Invalid speaking attempts' using errcode = '22023';
  end if;

  for r in select jsonb_array_elements(p_results) loop
    v_act := r->>'activity';
    if v_act is null or v_act not in ('reading','listening','dictation','grammar','quiz','review','speaking') then
      raise exception 'Invalid activity' using errcode = '22023';
    end if;
    if v_is_review <> (v_act = 'review') then
      raise exception 'Activity does not match lesson' using errcode = '22023';
    end if;
    if jsonb_typeof(r->'item') <> 'number' or (r->>'item')::int < 0 then
      raise exception 'Invalid item' using errcode = '22023';
    end if;
    if v_act = 'speaking' then
      if jsonb_typeof(r->'score') <> 'number' or (r->>'score')::int not between 0 and 100 then
        raise exception 'Invalid speaking score' using errcode = '22023';
      end if;
    elsif jsonb_typeof(r->'correct') <> 'boolean' then
      raise exception 'Invalid answer' using errcode = '22023';
    end if;
  end loop;

  select count(*) filter (where e->>'activity' <> 'speaking'),
         count(*) filter (where e->>'activity' <> 'speaking' and (e->>'correct')::boolean),
         count(*) filter (where e->>'activity' = 'speaking')
    into v_total, v_correct, v_spoken
    from jsonb_array_elements(p_results) e;
  if v_total = 0 then
    raise exception 'No answers' using errcode = '22023';
  end if;

  -- Same formulas the app showed before Phase 2
  v_score := round(v_correct * 100.0 / v_total);
  if v_is_review then
    v_xp := case when v_score >= 70 then 20 else 5 end;
  else
    v_xp := 10 + round(v_score / 10.0)::int + 2 * least(v_spoken, 3);
  end if;

  -- The learner's local date may differ from the server by a day (time zones)
  v_date := case when p_local_date between current_date - 1 and current_date + 1 then p_local_date else current_date end;
  v_seconds := least(greatest(coalesce(p_active_seconds, 0), 0), 3600);
  v_minutes := greatest(1, round(v_seconds / 60.0)::int);

  insert into public.lesson_completions (id, user_id, lesson_id, score, xp, active_seconds, local_date)
  values (p_completion_id, v_uid, p_lesson_id, v_score, v_xp, v_seconds, v_date);

  insert into public.attempt_results (completion_id, user_id, lesson_id, activity, item_index, correct, score, duration_sec)
  select p_completion_id, v_uid, p_lesson_id, e->>'activity', (e->>'item')::int,
         case when e->>'activity' = 'speaking' then null else (e->>'correct')::boolean end,
         case when e->>'activity' = 'speaking' then (e->>'score')::int else null end,
         case when jsonb_typeof(e->'duration') = 'number' then least(greatest((e->>'duration')::int, 0), 3600) else null end
    from jsonb_array_elements(p_results) e;

  insert into public.speaking_attempts (user_id, lesson_id, target_text, transcript, score)
  select v_uid, p_lesson_id, left(e->>'target', 500), left(e->>'transcript', 500),
         least(greatest(coalesce((e->>'score')::int, 0), 0), 100)
    from jsonb_array_elements(p_speaking) e;

  -- Best score is kept
  insert into public.lesson_progress (user_id, lesson_id, status, score, completed_at)
  values (v_uid, p_lesson_id, 'completed', v_score, now())
  on conflict (user_id, lesson_id) do update
    set status = 'completed',
        score = greatest(public.lesson_progress.score, excluded.score),
        completed_at = excluded.completed_at;

  -- One row per day; minutes and XP add up
  insert into public.activity_log (user_id, date, minutes, xp)
  values (v_uid, v_date, v_minutes, v_xp)
  on conflict (user_id, date) do update
    set minutes = public.activity_log.minutes + excluded.minutes,
        xp = public.activity_log.xp + excluded.xp;

  -- Streak = consecutive active days ending today
  v_day := v_date;
  while exists (select 1 from public.activity_log where user_id = v_uid and date = v_day) loop
    v_streak := v_streak + 1;
    v_day := v_day - 1;
  end loop;

  update public.profiles set xp = xp + v_xp, streak = v_streak where id = v_uid;

  return public._lesson_state(v_uid, p_lesson_id, v_date)
    || jsonb_build_object('score', v_score, 'xp_gained', v_xp, 'duplicate', false);
end;
$$;
revoke execute on function public.complete_lesson(uuid, text, date, int, jsonb, jsonb) from public, anon;
grant execute on function public.complete_lesson(uuid, text, date, int, jsonb, jsonb) to authenticated;

-- 6) Owner dashboard data. Refuses anyone who is not an owner.
create or replace function public.owner_learners()
returns table (
  id uuid, email text, name text, role text, level text, xp int, streak int,
  last_active date, lessons_done int, avg_best_score int, minutes_7d int,
  last_sign_in timestamptz, invited_at timestamptz
)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not public.is_owner() then
    raise exception 'Owner access only' using errcode = '42501';
  end if;
  return query
  select p.id, u.email::text, p.name, p.role, p.level, p.xp,
         case when la.d >= current_date - 1 then p.streak else 0 end,
         la.d,
         coalesce(lp.done, 0)::int,
         lp.avg_score::int,
         coalesce(m.mins, 0)::int,
         u.last_sign_in_at,
         u.created_at
    from public.profiles p
    join auth.users u on u.id = p.id
    left join lateral (select max(a.date) as d from public.activity_log a where a.user_id = p.id) la on true
    left join lateral (
      select count(*) filter (where x.lesson_id not like '%-review') as done,
             round(avg(x.score) filter (where x.lesson_id not like '%-review')) as avg_score
        from public.lesson_progress x where x.user_id = p.id) lp on true
    left join lateral (
      select sum(a.minutes) as mins from public.activity_log a
       where a.user_id = p.id and a.date >= current_date - 6) m on true
   order by la.d desc nulls last, p.name;
end;
$$;
revoke execute on function public.owner_learners() from public, anon;
grant execute on function public.owner_learners() to authenticated;

-- ################ fix-04-learning-tools.sql ################
-- ============================================================
-- Phases 3–9 — vocabulary review, study time, owner analytics
-- Run once in Supabase → SQL Editor AFTER fix-02 (safe to run again).
-- Nothing here deletes existing data.
-- ============================================================

-- 1) Vocabulary review (spaced repetition). The table already existed but was unused.
alter table public.user_words
  add column if not exists status text not null default 'new',
  add column if not exists lapses int not null default 0,
  add column if not exists favorite boolean not null default false,
  add column if not exists last_reviewed timestamptz,
  add column if not exists level text,
  add column if not exists lesson_id text,
  add column if not exists created_at timestamptz not null default now();
alter table public.user_words drop constraint if exists user_words_status_check;
alter table public.user_words add constraint user_words_status_check
  check (status in ('new', 'learning', 'difficult', 'mastered'));
create index if not exists user_words_due_idx on public.user_words (user_id, due_date);

-- 2) Writing and speaking practice history: extra details (optional columns).
alter table public.writing_submissions
  add column if not exists level text,
  add column if not exists word_count int;
alter table public.conversations
  add column if not exists level text,
  add column if not exists score int;

-- 3) log_study(): adds practice minutes (word review, library, writing, speaking) to today.
--    No XP is given here, so it cannot be used to farm points. Keeps the streak up to date.
create or replace function public.log_study(p_seconds int, p_local_date date)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_date date;
  v_minutes int;
  v_streak int := 0;
  v_day date;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if coalesce(p_seconds, 0) < 30 then
    return jsonb_build_object('logged', false);
  end if;
  v_date := case when p_local_date between current_date - 1 and current_date + 1 then p_local_date else current_date end;
  v_minutes := greatest(1, round(least(p_seconds, 1800) / 60.0)::int);

  insert into public.activity_log (user_id, date, minutes, xp)
  values (v_uid, v_date, v_minutes, 0)
  on conflict (user_id, date) do update set minutes = public.activity_log.minutes + excluded.minutes;

  v_day := v_date;
  while exists (select 1 from public.activity_log where user_id = v_uid and date = v_day) loop
    v_streak := v_streak + 1;
    v_day := v_day - 1;
  end loop;
  update public.profiles set streak = v_streak where id = v_uid;

  return jsonb_build_object(
    'logged', true,
    'day', (select to_jsonb(x) from (select date, minutes, xp from public.activity_log
             where user_id = v_uid and date = v_date) x),
    'streak', v_streak);
end;
$$;
revoke execute on function public.log_study(int, date) from public, anon;
grant execute on function public.log_study(int, date) to authenticated;

-- 4) owner_overview(): numbers for the top of the owner dashboard. Owners only.
create or replace function public.owner_overview()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_owner() then
    raise exception 'Owner access only' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'learners', (select count(*) from public.profiles),
    'active_7d', (select count(distinct user_id) from public.activity_log where date >= current_date - 6),
    'minutes_7d', (select coalesce(sum(minutes), 0) from public.activity_log where date >= current_date - 6),
    'minutes_total', (select coalesce(sum(minutes), 0) from public.activity_log),
    'completions', (select count(*) from public.lesson_completions),
    'avg_score', (select round(avg(score)) from public.lesson_completions),
    'xp_buckets', (select coalesce(jsonb_agg(b order by (b->>'from')::int), '[]'::jsonb) from (
        select jsonb_build_object('from', (xp / 100) * 100, 'learners', count(*)) as b
          from public.profiles group by xp / 100) t),
    'hardest', (select coalesce(jsonb_agg(h), '[]'::jsonb) from (
        select lesson_id, count(*) as attempts, round(avg(score)) as avg_score
          from public.lesson_completions group by lesson_id
          order by avg(score) asc, count(*) desc limit 5) h),
    'words_tracked', (select count(*) from public.user_words),
    'writing_count', (select count(*) from public.writing_submissions),
    'speaking_count', (select count(*) from public.conversations)
  );
end;
$$;
revoke execute on function public.owner_overview() from public, anon;
grant execute on function public.owner_overview() to authenticated;


-- 5) C2 level: allow it on profiles and in complete_lesson() (same function as fix-02, only the lesson id rule changes).
alter table public.profiles drop constraint if exists profiles_level_check;
alter table public.profiles add constraint profiles_level_check
  check (level in ('A1','A2','B1','B2','C1','C2'));

create or replace function public.complete_lesson(
  p_completion_id uuid,
  p_lesson_id text,
  p_local_date date,
  p_active_seconds int,
  p_results jsonb,
  p_speaking jsonb default '[]'::jsonb
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_is_review boolean;
  v_date date;
  v_seconds int;
  v_minutes int;
  v_total int;
  v_correct int;
  v_spoken int;
  v_score int;
  v_xp int;
  v_streak int := 0;
  v_day date;
  v_act text;
  v_existing public.lesson_completions%rowtype;
  r jsonb;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  -- Same completion sent twice (double tap / retry): return what was saved, add nothing.
  select * into v_existing from public.lesson_completions where id = p_completion_id;
  if found then
    if v_existing.user_id <> v_uid then
      raise exception 'Invalid completion id' using errcode = '22023';
    end if;
    return public._lesson_state(v_uid, v_existing.lesson_id, v_existing.local_date)
      || jsonb_build_object('score', v_existing.score, 'xp_gained', v_existing.xp, 'duplicate', true);
  end if;

  -- Validate the lesson id (e.g. a1-u1-l3 or a1-u1-review)
  if p_lesson_id is null or p_lesson_id !~ '^(a1|a2|b1|b2|c1|c2)-u[0-9]{1,2}(-l[0-9]{1,2}|-review)$' then
    raise exception 'Unknown lesson' using errcode = '22023';
  end if;
  v_is_review := p_lesson_id like '%-review';

  -- Validate the answers
  if p_results is null or jsonb_typeof(p_results) <> 'array'
     or jsonb_array_length(p_results) = 0 or jsonb_array_length(p_results) > 60 then
    raise exception 'Invalid results' using errcode = '22023';
  end if;
  if p_speaking is null or jsonb_typeof(p_speaking) <> 'array' or jsonb_array_length(p_speaking) > 30 then
    raise exception 'Invalid speaking attempts' using errcode = '22023';
  end if;

  for r in select jsonb_array_elements(p_results) loop
    v_act := r->>'activity';
    if v_act is null or v_act not in ('reading','listening','dictation','grammar','quiz','review','speaking') then
      raise exception 'Invalid activity' using errcode = '22023';
    end if;
    if v_is_review <> (v_act = 'review') then
      raise exception 'Activity does not match lesson' using errcode = '22023';
    end if;
    if jsonb_typeof(r->'item') <> 'number' or (r->>'item')::int < 0 then
      raise exception 'Invalid item' using errcode = '22023';
    end if;
    if v_act = 'speaking' then
      if jsonb_typeof(r->'score') <> 'number' or (r->>'score')::int not between 0 and 100 then
        raise exception 'Invalid speaking score' using errcode = '22023';
      end if;
    elsif jsonb_typeof(r->'correct') <> 'boolean' then
      raise exception 'Invalid answer' using errcode = '22023';
    end if;
  end loop;

  select count(*) filter (where e->>'activity' <> 'speaking'),
         count(*) filter (where e->>'activity' <> 'speaking' and (e->>'correct')::boolean),
         count(*) filter (where e->>'activity' = 'speaking')
    into v_total, v_correct, v_spoken
    from jsonb_array_elements(p_results) e;
  if v_total = 0 then
    raise exception 'No answers' using errcode = '22023';
  end if;

  -- Same formulas the app showed before Phase 2
  v_score := round(v_correct * 100.0 / v_total);
  if v_is_review then
    v_xp := case when v_score >= 70 then 20 else 5 end;
  else
    v_xp := 10 + round(v_score / 10.0)::int + 2 * least(v_spoken, 3);
  end if;

  -- The learner's local date may differ from the server by a day (time zones)
  v_date := case when p_local_date between current_date - 1 and current_date + 1 then p_local_date else current_date end;
  v_seconds := least(greatest(coalesce(p_active_seconds, 0), 0), 3600);
  v_minutes := greatest(1, round(v_seconds / 60.0)::int);

  insert into public.lesson_completions (id, user_id, lesson_id, score, xp, active_seconds, local_date)
  values (p_completion_id, v_uid, p_lesson_id, v_score, v_xp, v_seconds, v_date);

  insert into public.attempt_results (completion_id, user_id, lesson_id, activity, item_index, correct, score, duration_sec)
  select p_completion_id, v_uid, p_lesson_id, e->>'activity', (e->>'item')::int,
         case when e->>'activity' = 'speaking' then null else (e->>'correct')::boolean end,
         case when e->>'activity' = 'speaking' then (e->>'score')::int else null end,
         case when jsonb_typeof(e->'duration') = 'number' then least(greatest((e->>'duration')::int, 0), 3600) else null end
    from jsonb_array_elements(p_results) e;

  insert into public.speaking_attempts (user_id, lesson_id, target_text, transcript, score)
  select v_uid, p_lesson_id, left(e->>'target', 500), left(e->>'transcript', 500),
         least(greatest(coalesce((e->>'score')::int, 0), 0), 100)
    from jsonb_array_elements(p_speaking) e;

  -- Best score is kept
  insert into public.lesson_progress (user_id, lesson_id, status, score, completed_at)
  values (v_uid, p_lesson_id, 'completed', v_score, now())
  on conflict (user_id, lesson_id) do update
    set status = 'completed',
        score = greatest(public.lesson_progress.score, excluded.score),
        completed_at = excluded.completed_at;

  -- One row per day; minutes and XP add up
  insert into public.activity_log (user_id, date, minutes, xp)
  values (v_uid, v_date, v_minutes, v_xp)
  on conflict (user_id, date) do update
    set minutes = public.activity_log.minutes + excluded.minutes,
        xp = public.activity_log.xp + excluded.xp;

  -- Streak = consecutive active days ending today
  v_day := v_date;
  while exists (select 1 from public.activity_log where user_id = v_uid and date = v_day) loop
    v_streak := v_streak + 1;
    v_day := v_day - 1;
  end loop;

  update public.profiles set xp = xp + v_xp, streak = v_streak where id = v_uid;

  return public._lesson_state(v_uid, p_lesson_id, v_date)
    || jsonb_build_object('score', v_score, 'xp_gained', v_xp, 'duplicate', false);
end;
$$;
revoke execute on function public.complete_lesson(uuid, text, date, int, jsonb, jsonb) from public, anon;
grant execute on function public.complete_lesson(uuid, text, date, int, jsonb, jsonb) to authenticated;

-- ################ fix-05-mistakes-reminders.sql ################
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

-- ################ CHECKLIST ################
-- Every row should say ok = true.
select item, ok from (values
  ('table lesson_completions', to_regclass('public.lesson_completions') is not null),
  ('table attempt_results', to_regclass('public.attempt_results') is not null),
  ('table user_mistakes', to_regclass('public.user_mistakes') is not null),
  ('table push_subscriptions', to_regclass('public.push_subscriptions') is not null),
  ('user_words.status', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'user_words' and column_name = 'status')),
  ('writing_submissions.level', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'writing_submissions' and column_name = 'level')),
  ('conversations.score', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'conversations' and column_name = 'score')),
  ('function complete_lesson', to_regprocedure('public.complete_lesson(uuid,text,date,integer,jsonb,jsonb)') is not null),
  ('function log_study', to_regprocedure('public.log_study(integer,date)') is not null),
  ('function owner_learners', to_regprocedure('public.owner_learners()') is not null),
  ('function owner_overview', to_regprocedure('public.owner_overview()') is not null)
) as t(item, ok);
