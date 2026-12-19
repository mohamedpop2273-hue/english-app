# Project Audit (summary)

The full Phase 1 audit was delivered as a report and PDF on 19 Dec 2026 (`English-App-Audit-Report.pdf` in the owner's Documents folder). Key findings and what happened to them:

| Finding (Phase 1) | Severity | Status now |
|---|---|---|
| Learners can't receive login emails (default Supabase email) | Critical | 🟡 Owner must configure Gmail SMTP |
| No server layer for secrets | High | ✅ `/api/check` route pattern added (ready for future AI keys) |
| Scores and XP trusted from the browser | High | ✅ `complete_lesson()` computes them; direct writes revoked |
| Thin content (1 unit per level, no C2) | Medium | 🟡 C2 unit added; more units still needed |
| Silent save failures | Medium | ✅ fixed with messages, retry, offline queue |
| Lesson completion = 3 separate writes | Medium | ✅ one transaction |
| iPhone home-screen app vs email links | Medium | ⏳ code login not built |
| Duplicate data load on start | Low | ✅ fixed |
| Wall-clock study minutes | Low | ✅ active-time counter |
| PostCSS advisory inside Next.js | Low | ⏳ needs a planned Next.js major upgrade |
| No CSP header | Low | ⏳ |

## Educational audit
- Each lesson follows a solid sequence (vocabulary → reading → listening → dictation → grammar → practice → speaking → quiz) with Arabic support fading by level.
- Missing before this work: vocabulary review, writing practice, conversation practice, pronunciation focus, progress feedback beyond XP. All now exist in free form.
- Still missing: more units per level, longer advanced readings, placement for listening/speaking/writing, collocations/synonyms per word.
