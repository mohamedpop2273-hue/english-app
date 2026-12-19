# Database Documentation

Provider: **Supabase (PostgreSQL)**. All per-learner tables have Row Level Security (RLS): a learner sees only their own rows; an owner (`profiles.role = 'owner'`) can read everyone's.

## Migration files (run in order in Supabase → SQL Editor)

| File | Status | What it does |
|---|---|---|
| `supabase/schema.sql` | Applied | Base tables, RLS, `is_owner()`, profile trigger |
| `supabase/fix-01-grants.sql` | Applied | Table privileges for signed-in users |
| `supabase/fix-02-phase2.sql` | Applied 19 Dec 2026 | `lesson_completions`, `attempt_results`, `complete_lesson()`, `owner_learners()`, locks direct XP/progress writes |
| `supabase/fix-03-make-owner.sql` | **Not run yet** | Sets the owner account |
| `supabase/fix-04-learning-tools.sql` | **Not run yet** | Word review columns, `log_study()`, `owner_overview()`, C2 level |

## Tables

| Table | Purpose | Learner can | Written by |
|---|---|---|---|
| `profiles` | name, role, level, daily goal, XP, streak | read own; update name, level, goal | app (basic fields); `complete_lesson()`, `log_study()` (XP/streak) |
| `placement_results` | each placement test result | read/insert own | app |
| `lesson_progress` | best score per lesson/review | read own | `complete_lesson()` only |
| `activity_log` | minutes + XP per day | read own | `complete_lesson()`, `log_study()` only |
| `lesson_completions` | one row per finished lesson/review (id from the app → no double counting) | read own | `complete_lesson()` only |
| `attempt_results` | one row per answer: activity, item, correct, score, seconds | read own | `complete_lesson()` only |
| `speaking_attempts` | each "repeat after me" try | read own | `complete_lesson()` only |
| `user_words` | spaced-repetition state per word (ease, interval, due date, status, favorite) | full access to own | app |
| `writing_submissions` | writing practice: text, corrected text, issues, score | full access to own | app |
| `conversations` | speaking roleplays: messages, feedback, score | full access to own | app |
| `units`, `lessons` | reserved (content lives in `src/content/*.json`) | read | — |

## Functions

| Function | Security | Purpose |
|---|---|---|
| `complete_lesson(id, lesson, date, seconds, results, speaking)` | SECURITY DEFINER, `search_path=public`, signed-in only | Validates answers, computes score and XP, writes progress, activity, attempts, speaking tries and streak in one transaction; repeated ids return the saved result |
| `log_study(seconds, date)` | same | Adds practice minutes (no XP), updates streak; ignores < 30 s |
| `owner_learners()` | same; raises 42501 unless owner | Learner list with level, last active, streak, lessons, scores, minutes |
| `owner_overview()` | same; raises 42501 unless owner | Totals, active users, hardest lessons, XP spread |
| `is_owner()` | SECURITY DEFINER | Used by policies |
| `_lesson_state()` | not executable by users | Internal helper |

## Scoring rules (database and `src/lib/progress.ts` must match)

- Score = correct graded answers ÷ graded answers × 100 (speaking items are not graded right/wrong).
- Lesson XP = 10 + round(score ÷ 10) + 2 × spoken sentences (max 3). Review XP = 20 if score ≥ 70, else 5.
- Minutes = active seconds ÷ 60 (min 1, max 60 per lesson; max 30 per practice log).
- Streak = consecutive days with any activity row, ending on the learner's local date.
