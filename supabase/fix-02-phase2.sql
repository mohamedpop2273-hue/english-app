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
