# AI-DPRT

AI-assisted review of local authority (PBT) flood preparedness plans — a pilot toolkit.
**The AI drafts, the officer decides.** Every page shows: *Draft for officer verification. Not an official assessment.*

- What to build: [BRIEF.md](BRIEF.md)
- How it fits together: [ARCHITECTURE.md](ARCHITECTURE.md)
- Screen mockups: [`mockup/`](mockup/)

## Current status

The six screens work end to end with **sample data**:

1. Plans list · 2. New plan · 3. Plan detail (run review) · 4. Verify scores · 5. Result · 6. Action register + CSV export

- The rubric (v2.8, 28 items, 8 critical gaps) and the score calculation are real (`src/rubric.ts`, `src/scoring.ts`).
- The AI review is **simulated** with sample scores; the real Gemini call comes in build step 4.
- Changes are kept **in the browser only** and reset on reload; the database comes in build step 2.

## Run it locally

Needs Node.js (LTS) and Git.

```
npm install
npm run dev
```

Then open http://localhost:3000.

Other commands: `npm run build` (production build) · `npm run typecheck` (TypeScript checks).

## Quality checks (definition of done)

`npm run quality-check` runs the AI review twice on the public Seberang Perai plan (Neon `dev` branch only) and writes a report to `scripts/reports/`. Each run saves two unverified AI reviews on `dev`.

Results on 3 Dec 2026, model `gemini-3.5-flash-lite`, rubric v2.8, prompt `review-v1`:

| Check | Target | Result |
|---|---|---|
| Quote and page right, 10 sampled items (sample seed 91488) | at least 9 of 10 | **10 of 10 by the script: met.** The officer's check by hand against the PDF is still to be done. |
| Scores changed between two runs | few or none | **5 of 28 changed**, each by 1 point: 1.1 (1→2), 2.1 (3→2), 2.3 (1→2), 4.2 (1→0), 5.2 (0→1). Officer to judge. |
| Lampiran A–V flagged as missing | yes | **Met in both runs** (all 22 listed) |
| Overall draft score against the manual 28/100, Initial (rubric v2.6) | sense check only | **25.3 and 26.3, Initial** in both runs. Slightly lower than the manual test, where somewhat higher was expected. |

Also seen: 2 of the 10 sampled quotes (2.2 and 3.6) were longer than the 25-word limit. The app flags these for the officer.

## Deploy

Hosted on Vercel, connected to this GitHub repository: every push to `main` deploys automatically.
Secrets (`DATABASE_URL`, `GEMINI_API_KEY`, `GEMINI_MODEL`) live only in Vercel environment variables — see `.env.example`.

## Why each tool

| Job | Tool | Why |
|---|---|---|
| App framework | TanStack Start | Pages and server code in one project |
| Language | TypeScript | Type checks catch mistakes; AI tools know it well |
| Build tool | Vite (+ Nitro) | Fast builds; Nitro packages the server for Vercel |
| Runtime AI | Google Gemini API | Matches the Gemini Gem used in the MyGovUC pilot (step 4) |
| Code history | Git + GitHub | Version control and rollback |
| Hosting | Vercel | Simple deploys from GitHub |
| Database | PostgreSQL on Neon + Drizzle ORM | Standard SQL, readable queries (step 2) |

## Data rule

Only **public or dummy** plan text may be used — the Gemini API is outside MyGovUC.
