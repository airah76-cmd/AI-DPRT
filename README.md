# AI-DPRT

AI-assisted review of local authority (PBT) flood preparedness plans — a pilot toolkit.
**The AI drafts, the officer decides.** Every page shows: *Draft for officer verification. Not an official assessment.*

- What to build: [BRIEF.md](BRIEF.md)
- How it fits together: [ARCHITECTURE.md](ARCHITECTURE.md)
- Screen mockups: [`mockup/`](mockup/)

## Current status

The MVP works end to end on real data in the database. The six screens:

1. Plans list · 2. New plan · 3. Plan detail (run review) · 4. Verify scores · 5. Result · 6. Action register + CSV export

- **AI review:** Google Gemini drafts a score, quote, page and note for each item, and draft actions. A draft that does not match the fixed format is retried once, then refused.
- **Officer verification:** every item is accepted or edited by the officer, one at a time. The score, rating and critical gaps are calculated in code (`src/scoring.ts`) from the officer's scores only. **Score manually** works without AI.
- **Audit log:** every change to a plan, review, score or action is recorded in the same database transaction.
- **Rubric:** v2.8, 28 items, 8 critical gaps (`src/rubric.ts`).

## Run it locally

Needs Node.js (LTS), Git, a Neon PostgreSQL database and a Gemini API key.

1. Install the libraries:

   ```
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in the values. Use the Neon `dev` branch, never `production`. Never commit `.env`.
3. Create the database tables (applies the SQL files in `drizzle/`):

   ```
   npm run db:migrate
   ```
4. Load the public Seberang Perai plan. `seed:text` is needed only if the PDF changes; its output is already in `seed/seberang-perai.txt`:

   ```
   npm run seed:text
   npm run seed
   ```
5. Start the app, then open http://localhost:3000:

   ```
   npm run build
   node --env-file=.env .output/server/index.mjs
   ```

   For development, `npm run dev` starts it with live reload.

| Command | What it does |
|---|---|
| `npm test` | Runs the tests (Vitest) |
| `npm run typecheck` | TypeScript checks |
| `npm run build` | Production build |
| `npm run db:generate` | Writes a new SQL migration after a change to `src/db/schema.ts`. Never use `drizzle-kit push`. |
| `npm run db:migrate` | Applies migrations: `dev` first, then `production` |
| `npm run db:check-tx`, `db:check-plan`, `db:check-review`, `db:check-ai-review`, `db:check-result`, `db:check-actions` | Check the database functions against the `dev` branch |
| `npm run ai:check` | One real Gemini call on public text |
| `npm run quality-check` | The quality checks below (real Gemini calls) |

## Quality checks (definition of done)

`npm run quality-check` runs the AI review twice on the public Seberang Perai plan (Neon `dev` branch only) and writes a report to `scripts/reports/`. Each run saves two unverified AI reviews on `dev`.

Results on 3 Dec 2026, model `gemini-3.5-flash-lite`, rubric v2.8, prompt `review-v1`:

| Check | Target | Result |
|---|---|---|
| Quote and page right, 10 sampled items (sample seed 91488) | at least 9 of 10 | **10 of 10 by the script, and 10 of 10 by the officer's check by hand against the PDF: met.** |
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
| Runtime AI | Google Gemini API (`@google/genai`) | Matches the Gemini Gem used in the MyGovUC pilot |
| Code history | Git + GitHub | Version control and rollback |
| Hosting | Vercel | Simple deploys from GitHub |
| Database | PostgreSQL on Neon | Standard SQL; database branches for safe changes |
| DB access | Drizzle ORM (+ drizzle-kit) | Readable, close to SQL; migrations are plain SQL files in git |
| DB connection | Neon serverless driver (`@neondatabase/serverless`) | Works from Vercel functions; its WebSocket Pool supports transactions, which the audit log needs |
| Input checks | Zod | One set of rules checks forms, server input and the AI's reply |
| Tests | Vitest | Fast tests that use the same setup as Vite |
| PDF to text | pdfjs-dist | Reads the seed PDF page by page, so `[p.N]` markers are right (seed script only) |
| Run scripts | tsx | Runs the TypeScript scripts in `scripts/` directly |

## Data rule

Only **public or dummy** plan text may be used — the Gemini API is outside MyGovUC.
