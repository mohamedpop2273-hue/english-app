# System Architecture

```
Phone / PC browser (PWA, Next.js client pages)
   │  supabase-js (publishable key, user session)
   ├──────────────► Supabase Auth (magic link, invite only, Gmail SMTP)
   ├──────────────► Supabase Postgres (RLS + SECURITY DEFINER functions)
   │
   └─ fetch /api/check ─► Next.js Route Handler on Vercel (verifies session)
                              └──► LanguageTool public API (free grammar check)
Browser-native: speechSynthesis (listening), SpeechRecognition (speaking)
```

## Layers

| Layer | Where | Notes |
|---|---|---|
| Pages | `src/app/**/page.tsx` | Client components; mobile-first; bottom navigation `src/components/Nav.tsx` |
| Global state | `src/components/AppProvider.tsx` | user, profile, progress, words, pending saves, flash messages |
| Data access | `src/lib/store.ts` | Only place that talks to Supabase; local test mode mirror in `localStorage` |
| Rules | `src/lib/progress.ts` (score/XP/streak), `src/lib/srs.ts` (word review), `src/lib/plan.ts` (roadmap, recommendations), `src/lib/writing.ts` | Pure functions |
| Content | `src/content/*.json` | 6 units (A1–C2), 30 lessons, 30 dialogues, 24 placement questions, 22 writing tasks, 11 roleplays, 5 pronunciation drills |
| Server | `src/app/api/check/route.ts` | Only server code; holds no secrets today; future AI routes go here |
| Database | `supabase/*.sql` | See `DATABASE_DOCUMENTATION.md` |

## Main screens

`/home` (plan, path) · `/lesson/[id]` · `/review/[unitId]` · `/words`, `/words/review` · `/practice` → `/practice/write`, `/practice/speak`, `/practice/pronounce` · `/library`, `/library/[id]` · `/progress` · `/owner` · `/login`, `/welcome`, `/placement`

## Design decisions

- **Trust boundary:** XP, streak, progress and attempts are written only by database functions; the browser sends answers, not scores.
- **No double counting:** each finished lesson has a client-generated UUID; the database ignores repeats.
- **No lost progress:** a finished lesson is queued in `localStorage` until the server confirms it.
- **Free first:** paid features are designed as server routes with env-var keys and are listed in `DEFERRED_TASKS_AND_FUTURE_BUDGET.md`.
- **Content as files:** versioned with git, reviewable, no admin UI needed for a small team.
