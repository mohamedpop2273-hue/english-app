-- Fix: give signed-in users permission to use the tables.
-- (Newer Supabase projects don't grant this automatically.)
-- Row Level Security still limits every user to their own rows.
grant usage on schema public to authenticated;
grant select on public.profiles to authenticated;
grant update (name, level, daily_goal_min, streak, xp) on public.profiles to authenticated;
grant select, insert, update, delete on
  public.placement_results, public.lesson_progress, public.activity_log,
  public.user_words, public.speaking_attempts, public.writing_submissions, public.conversations
  to authenticated;
grant select on public.units, public.lessons to authenticated;
grant usage on all sequences in schema public to authenticated;
