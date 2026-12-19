# Deferred Tasks and Future Budget

These features need money (paid API, paid service or paid plan). They are **locked**: none of them is active, no account was created and no credits were used. Each one stays locked until the owner gives an explicit instruction to activate it.

Prices were checked on 19 Dec 2026 where a reliable source was available. Always re-check before activating.

| Feature | Why deferred | Estimated cost | Dependencies | Activation steps |
|---|---|---|---|---|
| **AI writing teacher** (explanations in the learner's level, rewriting suggestions, coherence and vocabulary feedback, CEFR-based score) | Needs a paid AI API (Anthropic Claude). The free checker (LanguageTool) only finds grammar, spelling and punctuation issues. | Claude Haiku 5.5: $0.10 per million input tokens, $0.50 per million output tokens. One feedback ≈ 1,500 input + 800 output tokens ≈ **$0.0006**. 5 learners × 5 texts/day × 30 days ≈ **$0.50/month**. | Anthropic API account with billing and a spending limit; server route (pattern already exists in `src/app/api/check/route.ts`); `writing_submissions.feedback` column (exists). | 1. Owner creates an Anthropic API key and sets a monthly limit. 2. Add `ANTHROPIC_API_KEY` to Vercel env vars (never `NEXT_PUBLIC_`). 3. Ask Claude Code to "activate the AI writing teacher". |
| **AI speaking teacher** (open conversation that adapts to the learner, explains mistakes, suggests better expressions) | Needs a paid AI API. Current conversations are scripted roleplays plus the free grammar check. | Same model as above. A 10-turn conversation ≈ 6,000 input + 2,000 output tokens ≈ **$0.002**. 5 learners × 1/day ≈ **$0.30/month**. | Same as above; `conversations` table (exists). | Same as above, then "activate the AI speaking teacher". |
| **Pronunciation scoring** (sound-level accuracy, not just recognised words) | The browser's free speech recognition only returns words. True pronunciation assessment needs a paid speech service (for example Azure Speech pronunciation assessment). | Usage-based, typically around $1 per audio hour on pay-as-you-go plans (check the provider's current price). 5 learners × 10 min/day ≈ 25 h/month ≈ **~$25/month**. | Speech provider account; audio upload route; consent text for recording. | Choose a provider, create a key, add it as a server env var, ask for "pronunciation scoring". |
| **Natural voices** (human-like text-to-speech instead of device voices) | Device voices are free but sound robotic and differ by phone. Neural TTS services are paid. | Typically $4–16 per million characters (check provider). Pre-generating all current dialogues once (~60,000 characters) costs **under $1**; storage on Supabase free tier is enough at this size. | TTS provider key; Supabase Storage bucket; script to pre-generate audio. | Approve provider, then "generate natural audio for the listening library". |
| **Higher-volume grammar checking** | The free public LanguageTool API allows about 20 requests per minute per IP and 20 KB per request. Enough for 5 learners; may be too little for many learners at once. | LanguageTool Premium API, paid plan (check current price), or self-host LanguageTool on a paid server (~$5–10/month VPS). | `LANGUAGETOOL_URL` env var is already supported in `src/app/api/check/route.ts`. | Set `LANGUAGETOOL_URL` (and key if required) in Vercel. |
| **Custom domain** (e.g. `englishapp.com` instead of `*.vercel.app`) | Domains cost money. | ~$10–15/year. | Vercel project. | Buy a domain, add it in Vercel → Domains, update Supabase Site URL and Redirect URLs. |
| **Licensed books, podcasts and audiobooks** | Copyrighted content needs licences. The current library uses only original course texts. | Varies by publisher. | Licensing agreements; storage. | Owner decides on content partners. |

## Free alternatives already in place

| Need | Free solution used now | Limitation |
|---|---|---|
| Writing correction | LanguageTool public API via our own server route | Rule-based, not a teacher; misses some errors |
| Speaking practice | Browser speech recognition + scripted roleplays + grammar check of the transcript | Chrome/Edge/Safari only; no free conversation |
| Listening | Device text-to-speech | Voice quality varies by phone |
| Login emails | Gmail SMTP (owner's own Gmail App Password) | About 500 emails/day Gmail limit; fine for a small group |
