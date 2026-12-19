# English Learning App — Product Spec for Claude Code

> Put this file in an empty project folder, then tell Claude Code:
> "Read PRD-English-App.md and build Phase 1. Ask me before choosing anything not in the spec."
> Build one phase at a time. Test it on your phone before moving to the next phase.

---

## 1. Product summary

A mobile-first web app (PWA) that teaches English to Arabic speakers (Egyptian), from beginner (A1) to advanced (C1).
The learner takes a placement test, gets a level, then follows a daily learning path covering the 6 skills:
**Reading, Listening, Vocabulary, Grammar, Speaking, Writing**.

- Interface language: Egyptian Arabic (RTL). Learning content: English (LTR).
- Users: 1–5 people, invited by the owner. Not published on Google Play or App Store.
- Opens from a link on any phone, can be added to the Home Screen like a normal app.

---

## 2. Reference apps (what to borrow from each)

| App | What to borrow |
|---|---|
| Duolingo | Short daily lessons, learning path (units), streaks, XP, hearts/mistake review |
| Babbel | Real-life dialogues, grammar explained in the learner's own language |
| ELSA Speak | Pronunciation scoring per word and per sound, with retry |
| Anki / Memrise | Spaced repetition (SRS) for vocabulary |
| Praktika / Speak / Duolingo Max | Voice conversation with an AI tutor in role-play scenarios |
| Cambridge / EF SET | CEFR-based placement test and level descriptors |

---

## 3. Levels (CEFR)

| Level | Arabic label | Can do at the end |
|---|---|---|
| A1 | مبتدئ | Introduce self, daily routine, simple questions |
| A2 | أساسي | Shopping, travel, past events, simple plans |
| B1 | متوسط | Opinions, work, stories, handle most daily situations |
| B2 | فوق المتوسط | Discuss abstract topics, job interviews, argue a point |
| C1 | متقدم | Fluent, flexible language for work and study, idioms, nuance |

Each level = **8 units**. Each unit = **5 lessons + 1 unit review**.
Total target: 40 units, ~240 lessons (content can be generated in batches, see section 9).

---

## 4. User flow

1. **Welcome** → enter name → short explanation in Arabic.
2. **Placement test (adaptive, ~10 minutes)**
   - Section A — Grammar & vocabulary: adaptive multiple choice. Start at A2. Correct → harder question, wrong → easier. Stop after 20 questions or when the level is stable.
   - Section B — Reading: 1 short passage at the estimated level + 3 questions.
   - Section C — Listening: 2 audio clips + questions.
   - Section D — Speaking (optional): answer 2 questions by voice, AI estimates fluency.
   - Result screen: level (A1–C1), strengths and weaknesses per skill, explanation in Arabic.
3. **Home / Dashboard**: today's lesson, streak, XP, words due for review, skill radar chart.
4. **Lesson** (10–15 min), always in this order:
   1. Warm-up: 3 review words from SRS
   2. New vocabulary (5–8 words): word, Arabic meaning, example, audio, image optional
   3. Reading or Listening text using those words
   4. Grammar point (explained in Arabic, examples in English) + 4 exercises
   5. Speaking: repeat sentences (pronunciation score) + one open question
   6. Writing: 1 short task, AI corrects it
   7. Mini quiz (5 questions) → XP + lesson complete
5. **Unit review**: mixed quiz from all 5 lessons. Score ≥ 70% unlocks the next unit.
6. **Level-up test** at the end of each level.

---

## 5. Feature modules

### 5.1 Vocabulary + spaced repetition
- Every word learned enters the learner's deck.
- Use the SM-2 algorithm (like Anki): after each review the learner taps "Again / Hard / Good / Easy", and the next review date is calculated.
- Daily "Review" button on the dashboard with the number of words due.
- Exercise types: flashcard, Arabic → English choice, listen and pick the word, fill the gap, spell the word.

### 5.2 Reading
- Graded texts per level (A1: 60–100 words, C1: 400–600 words).
- Tap any word → Arabic meaning + "Add to my words".
- Question types: multiple choice, true/false, main idea, vocabulary in context.

### 5.3 Listening
- Audio generated with text-to-speech (TTS), speed control (0.75x / 1x).
- Show/hide transcript.
- Dictation exercise: listen and type the sentence.

### 5.4 Grammar
- Grammar syllabus mapped to CEFR (e.g. A1 present simple → C1 inversion, mixed conditionals).
- Explanation in Egyptian Arabic, short, with 3 examples.
- Exercises: choose, reorder words, correct the mistake, transform the sentence.

### 5.5 Speaking (the core feature)
Three levels of speaking practice:
1. **Repeat after me**: learner hears a sentence, records it. Show each word in green (correct) or red (wrong) and a score out of 100.
2. **Answer a question**: open answer, transcript shown, AI gives feedback on grammar, vocabulary and fluency.
3. **AI conversation (role-play)**: real-time voice chat with an AI tutor in a scenario fitting the level (café order at A1 → job interview at B2 → debate at C1). The tutor speaks slowly at low levels, corrects gently at the end, and gives 3 tips.

### 5.6 Writing
- Tasks per level (A1: write 3 sentences about your family → C1: opinion essay 250 words).
- AI returns: corrected version, each mistake explained in Arabic, a score (grammar, vocabulary, coherence, task) out of 10, and one improved sentence to learn.

### 5.7 Motivation
- Streak (consecutive days), XP per activity, daily goal (10 / 20 / 30 min).
- Weekly summary: minutes, words learned, speaking score trend.
- Badges: first lesson, 7-day streak, 100 words, level up.

### 5.8 Owner / admin view
- The owner (Mohamed) can see each learner's level, progress, last activity and weak skills.
- The owner can add new lessons or regenerate content.

---

## 6. Tech stack (cheap, works for 1–5 users)

| Part | Choice | Cost |
|---|---|---|
| Frontend | Next.js + TypeScript + Tailwind, installable PWA, RTL support | Free |
| Hosting | Vercel | Free tier |
| Database + login | Supabase (Postgres + Auth with email magic link) | Free tier |
| Speech to text | Web Speech API first; upgrade to OpenAI Whisper or Deepgram for accuracy | Free → small pay-per-use |
| Pronunciation scoring | Azure Speech "Pronunciation Assessment" (word + sound level scores) | Has a free monthly tier |
| Text to speech | Browser speechSynthesis first; upgrade to OpenAI TTS or ElevenLabs for natural voices | Free → small pay-per-use |
| AI tutor, writing feedback, content | Claude API (Anthropic), called only from server-side API routes | Pay-per-use, low for few users |

Rules for Claude Code:
- API keys live only in environment variables on the server. Never in frontend code.
- Every AI call has a daily limit per user to control cost.
- App must work on Android Chrome and iPhone Safari.

---

## 7. Data model (Supabase tables)

- `profiles`: id, name, role (owner / learner), level, daily_goal_min, streak, xp, created_at
- `placement_results`: user_id, level, scores_per_skill (json), taken_at
- `units`: id, level, order, title_en, title_ar
- `lessons`: id, unit_id, order, title_en, title_ar, content (json: words, text, grammar, exercises, speaking, writing)
- `lesson_progress`: user_id, lesson_id, status, score, completed_at
- `user_words`: user_id, word, meaning_ar, ease, interval_days, due_date, reps
- `speaking_attempts`: user_id, lesson_id, target_text, transcript, score, feedback (json), created_at
- `writing_submissions`: user_id, lesson_id, text, corrected, feedback (json), score, created_at
- `conversations`: user_id, scenario, messages (json), feedback (json), created_at
- `activity_log`: user_id, date, minutes, xp

---

## 8. AI prompts (system prompts to store in the code)

**Writing tutor**
> You are a friendly English teacher for Egyptian Arabic speakers at CEFR level {level}. Correct the learner's text. Return JSON: corrected_text, mistakes [{original, correction, explanation_ar}], scores {grammar, vocabulary, coherence, task} out of 10, one_tip_ar. Explanations in simple Egyptian Arabic. Don't rewrite their ideas, only their English.

**Conversation tutor**
> You are {persona} in this scenario: {scenario}. The learner is CEFR {level}. Use vocabulary and sentence length suitable for {level}. Keep replies under 2 sentences. Don't correct during the chat unless the meaning is unclear. At the end, return feedback JSON: 3 good things, 3 mistakes with corrections, explanation in Egyptian Arabic.

**Speaking answer feedback**
> Evaluate this spoken answer transcript for a CEFR {level} learner: fluency, grammar, vocabulary range, relevance. Scores out of 10, short feedback in Egyptian Arabic, and a model answer at the next level up.

**Content generator (for building lessons)**
> Create lesson {n} of unit "{unit}" for CEFR {level}, following this JSON schema: {schema}. Use natural, modern English. Topics relevant to young adults in Egypt. Arabic meanings in Egyptian Arabic.

---

## 9. Build phases (give Claude Code one phase at a time)

### Phase 1 — MVP (works end to end)
- Project setup, RTL Arabic UI, mobile-first design, PWA install.
- Supabase login (magic link) + profiles.
- Placement test (non-adaptive version, 20 questions, A1–C1).
- Dashboard + learning path.
- Lesson player with: vocabulary, reading, grammar, mini quiz.
- 1 full unit per level (5 units × 5 lessons) as seed content in JSON files.
- Deploy to Vercel and send the link.

### Phase 2 — Voice
- Listening with TTS + speed control + dictation.
- "Repeat after me" with speech-to-text and word-level green/red comparison.
- Open speaking answers with AI feedback.

### Phase 3 — AI tutor
- Writing correction.
- Voice role-play conversations (10 scenarios per level).
- Usage limits per user.

### Phase 4 — Retention
- Spaced repetition review (SM-2).
- Streaks, XP, daily goal, badges, weekly summary.
- Adaptive placement test + level-up tests.

### Phase 5 — Advanced & polish
- Pronunciation assessment per sound (Azure).
- Generate remaining content up to C1 with the content prompt, reviewed by the owner.
- Owner dashboard for learners' progress.
- Better TTS voices.

---

## 10. Definition of done for every phase
- Works on Android Chrome and iPhone Safari.
- Arabic text displays right-to-left, English text left-to-right, no mixed-direction bugs.
- No API key visible in the browser.
- Progress is saved in the database, not only on the device.
- Claude Code writes a short `README.md`: how to run, how to deploy, which keys are needed.
