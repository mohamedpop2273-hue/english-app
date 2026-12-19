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
