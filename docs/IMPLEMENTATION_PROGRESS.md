# Implementation Progress

Last updated: 19 Dec 2026. Read this first when continuing the project.

Legend: ✅ done and tested · 🟡 done, waiting for a manual step or a real-database test · 🔒 deferred (needs money, see `DEFERRED_TASKS_AND_FUTURE_BUDGET.md`) · ⏳ not done yet (free work remaining)

## Phase 1 — Audit & architecture
- ✅ Technical audit (`PROJECT_AUDIT.md`, PDF report in owner's Documents)
- ✅ Architecture (`SYSTEM_ARCHITECTURE.md`)

## Phase 2 — Foundations
- ✅ Error messages, retry, double-submit protection on welcome, placement, lessons, reviews
- ✅ Unsaved lessons kept on the device and re-sent
- 🟡 `complete_lesson()` server-side scoring/XP/streak (migration applied; live test with a signed-in user pending)
- 🟡 Attempt-level results (`attempt_results`)
- 🟡 Owner dashboard (needs `fix-03-make-owner.sql`; totals need `fix-04`)
- ✅ Active study time (pauses when hidden or idle)
- 🟡 Login emails for learners: Gmail SMTP must be set by the owner in Supabase
- ⏳ Password recovery / email verification: not applicable (passwordless magic link); a 6-digit code option for iPhone home-screen app is not built

## Phase 3 — Vocabulary
- ✅ Word list by level and topic, search, filters, favorites, Arabic, definitions, examples, pronunciation
- ✅ Spaced repetition (SM-2 style): new / learning / difficult / mastered / due
- ✅ Flashcard and multiple-choice review modes; forgotten words repeat in the session
- 🟡 Saving to Supabase needs `fix-04` (works in local test mode)
- ⏳ Synonyms, antonyms and collocations per word (content not written yet)

## Phase 4 — Writing
- ✅ 22 writing tasks A1–C2 (guided and free), tips, target words, example answers (A1–A2)
- ✅ Free automatic check (LanguageTool) with: what's wrong, correct form, why, how to avoid it, corrected version, accuracy score, next-practice advice, history
- 🔒 AI writing teacher (coherence, vocabulary upgrades, level-aware explanations)

## Phase 5 — Speaking
- ✅ 11 roleplays A1–C2 with partner voice, speech recognition or typing, phrase coverage, natural example, grammar check, history
- ✅ 5 pronunciation drills for Arabic speakers (p/b, v/f, i/ee, th, consonant groups)
- 🔒 Live AI conversation partner; 🔒 sound-level pronunciation scoring

## Phase 6 — Curriculum
- ✅ C2 level added: unit "Mastery and Precision", 5 lessons + 5 listening dialogues + 4 placement questions
- ⏳ More units per level (currently 1 unit = 5 lessons per level, 30 lessons total)
- ⏳ Readings at C1/C2 are ~300–350 words (CEFR guidance suggests longer)

## Phase 7 — Personalised roadmap
- ✅ Today's plan sized to daily goal (lesson, due words, weakest-skill practice, conversation)
- ✅ Weekly goals, milestones, level "can-do" statement
- ✅ My plan page `/plan` (20 Dec 2026), shown right after the placement test and linked from home: level goal, where to start, strongest/weakest skill with focus tips (Arabic help by level), weekly routine sized to the daily goal, unit path with progress and time estimate, books for the level. Logic in `src/lib/learningPlan.ts`
- ⏳ Placement does not test listening, speaking or writing yet

## Phase 8 — Library
- ✅ All 30 readings and 30 dialogues browsable by level and type, with questions, tap-to-translate words, speed control, transcripts
- ✅ Podcasts `/podcasts` (20 Dec 2026): 6 long original episodes (A1–C2, 3 parts each, ~3–8 min) between two hosts, read by the phone's voice (one voice per host), play/pause/continue, speed, play from any line, transcript with tap-any-word meanings and save to My words, Arabic summary, questions. Content `src/content/podcasts/*.json`. 🔒 Natural recorded voices are a paid option
- ✅ Short books (20 Dec 2026): 18 original graded stories, 3 per level (A1–C2, 3 chapters each, comprehension questions). Every word and glossary phrase can be tapped for its Arabic meaning, pronunciation and the sentence it appears in, and saved to My words. Arabic paragraph translations for A1–A2. Chapter bookmark per device. Content: `src/content/books/*.json`, general dictionary `src/content/dictionary.json`, logic `src/lib/books.ts`
- ⏳ More books per level
- 🔒 Licensed books, podcasts, audiobooks

## Phase 9 — Analytics & adaptation
- ✅ Progress page: minutes per day, skill accuracy with 2-week trend, words by status, writing/speaking averages
- ✅ Recommendations: harder material when scores ≥ 90%, repeat weak lessons, failed reviews, weakest skill, difficult words
- ✅ Owner overview: learners, active users, minutes, average score, hardest lessons, XP spread

## Extra features (20 Dec 2026)
- 🟡 My mistakes `/mistakes`: every wrong answer in lessons (reading, listening, dictation, grammar, quiz) and unit reviews is saved as a course key and comes back after 1, 3, 7 days; fixed after 3 right answers in a row. Shown in Today's plan and Practice. Needs `fix-05`. Logic `src/lib/mistakes.ts`
- ✅ Record and compare `/practice/shadow`: hear a sentence (lesson speaking sentences + roleplay examples by level), record yourself (MediaRecorder, max 15 s, never uploaded), play both, self-rate. Real-phone microphone test pending
- 🟡 Daily reminder: web push. Card on home (only when off) and My plan; service worker shows the notification; `/api/remind` runs daily at 16:00 UTC (Vercel Cron, `vercel.json`) and notifies only people who haven't studied today (Cairo date). Needs `fix-05` plus 4 Vercel settings (`NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`); keys generated into the git-ignored `reminder-keys.private.txt`. iPhone: only when added to Home Screen (iOS 16.4+)

## Database note (20 Dec 2026)
fix-02, fix-04 and fix-05 had shown "Success" in the SQL Editor but were not actually in the database. They were applied together with `supabase/fix-06-all-in-one.sql` (ends with an 11-item checklist) and verified with a read-only check. For future SQL: always clear the editor (Ctrl+A) before pasting, and end each script with a checklist query.

## Manual steps waiting for the owner
1. ✅ `supabase/fix-04-learning-tools.sql` run and deployed (20 Dec 2026).
2. ✅ `supabase/fix-03-make-owner.sql` run: owner role confirmed (20 Dec 2026). Daily reminder settings added in Vercel (4 env vars).
3. Gmail App Password → Supabase SMTP settings; raise email rate limit.
4. Sign in once in the testing browser so real-database tests can run, then deploy.
