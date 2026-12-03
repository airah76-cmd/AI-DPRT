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
- The AI review is **simulated** with sample scores; the real AI call comes in build step 4.
- Changes are kept **in the browser only** and reset on reload; the database comes in build step 2.

## Run it locally

Needs Node.js (LTS) and Git.

```
npm install
npm run dev
```

Then open http://localhost:3000.

Other commands: `npm run build` (production build) · `npm run typecheck` (TypeScript checks).

## Deploy

Hosted on Vercel, connected to this GitHub repository: every push to `main` deploys automatically.
Secrets (`DATABASE_URL`, `ANTHROPIC_API_KEY`, `CLAUDE_MODEL`) live only in Vercel environment variables — see `.env.example`.

## Why each tool

| Job | Tool | Why |
|---|---|---|
| App framework | TanStack Start | Pages and server code in one project |
| Language | TypeScript | Type checks catch mistakes; AI tools know it well |
| Build tool | Vite (+ Nitro) | Fast builds; Nitro packages the server for Vercel |
| Runtime AI | Anthropic Claude API | Chosen by the plan owner in place of Gemini (ticket 13) |
| Code history | Git + GitHub | Version control and rollback |
| Hosting | Vercel | Simple deploys from GitHub |
| Database | PostgreSQL on Neon + Drizzle ORM | Standard SQL, readable queries (step 2) |

## Data rule

Only **public or dummy** plan text may be used — the Claude API is outside MyGovUC.
