# Testing Report

Date: 19 Dec 2026. No automated test suite exists yet; tests were run by driving the app in a browser and with static checks.

## Static checks
| Check | Result |
|---|---|
| TypeScript `tsc --noEmit` | ✅ 0 errors |
| ESLint | ✅ 0 errors, 0 warnings |
| Production build `next build` | ✅ 23 routes built |
| SQL `complete_lesson()` copy in fix-04 | ✅ identical to fix-02 except the C2 lesson-id rule (compared by script) |

## Local test mode (browser, no database)
| Test | Result |
|---|---|
| Full A1 lesson: 16 answers, 3 correct | ✅ 19%, +12 XP, streak 1→2, "Saved ✓" |
| Unit review, Save tapped twice | ✅ saved once |
| Full C2 lesson (all 13 screen types) | ✅ completes and saves; 6 C2 words added to review list |
| Words from earlier lessons back-filled into the review list | ✅ 6 A1 words added |
| Flashcard review, "Forgot" on first card | ✅ card repeated; intervals 1d; status learning; lapse recorded |
| Writing check (LanguageTool via `/api/check`) | ✅ 3–4 issues found in a sample with known errors; explanations, corrected text, score and save work |
| Conversation (typed answers) | ✅ phrase coverage, examples, grammar check, saved with score |
| Library listening item + questions | ✅ |
| Progress page, recommendations, week chart | ✅ |
| Short books: every word in all 6 books has a meaning (checked by script, 0 missing) | ✅ |
| Tap a word ("wakes" → from: wake, يصحى) and a phrase ("lined with"); add both to My words; both appear on the Words page | ✅ |
| A2 book "Show Arabic" per paragraph at 375 px | ✅ |
| Lesson with wrong answers → 13 mistakes saved (reading, listening, dictation, grammar, quiz); "Fix 13 mistakes" in Today's plan | ✅ |
| Mistake answered right → streak 1, comes back tomorrow; session counter moves on | ✅ |
| Record and compare page and round screen render | ✅ (microphone recording not testable here; test on a phone) |
| `/api/remind` without the secret → 401 | ✅ |
| Owner page in local mode | ✅ explains it needs the online database |
| Mobile width 375 px (words page) | ✅ no horizontal scroll, bottom navigation visible |
| Browser console | ✅ no runtime errors (one compile error appeared mid-edit and was fixed) |

## Real database (Supabase)
| Test | Result |
|---|---|
| `fix-02` migration | ✅ "Success" in SQL Editor |
| Deployment of Phase 2 | ✅ live, `/owner` responds |
| `fix-04` migration | ⚠️ showed "Success" but was NOT applied (found 20 Dec 2026 when writing history failed on a phone) |
| Read-only structure check of the live database (every table, column and function the app uses, with the public key) | ❌ before: fix-02, fix-04 and fix-05 objects all missing · ✅ after `fix-06-all-in-one.sql`: all present; anonymous calls to every function are refused (42501) |
| `fix-06-all-in-one.sql` checklist (11 items) | ✅ all true (20 Dec 2026) |
| Owner's phone after fix-06: Writing history, Words, lesson save ("Saved ✓") | ✅ reported working by the owner (20 Dec 2026) |
| Deployment of free roadmap | ✅ live; `/words`, `/practice`, `/library`, `/progress` respond 200 |
| Lesson save through `complete_lesson()` | ⏳ needs a signed-in session |
| Direct XP/streak update refused | ⏳ needs a signed-in session |
| Non-owner refused by `owner_learners()`, owner allowed after fix-03 | ⏳ |
| Learner A cannot read learner B | ⏳ needs a second invited learner |
| Word review, writing, conversations saved online | ⏳ needs `fix-04` |
| Offline save → queued → "Save now" | ⏳ |
| Microphone speaking on a phone | ⏳ (worked earlier on PC Chrome) |
