# AI-DPRT — Build tickets (MVP v1)

12 tickets covering build steps 2–8 of [`BRIEF.md`](../BRIEF.md) §10, plus the screen work needed to take the six existing screens from sample data to real data.

**Where things stand (2 Dec 2026):** the six screens, `src/rubric.ts` and `src/scoring.ts` exist and match the mockups in [`mockup/`](../mockup/). All data is sample data held in the browser (`src/data/store.ts`). There is no database, no Gemini call, and no tests yet.

**Rule for every ticket that touches a screen:** it is done only when that screen works on real data, shows loading / saving / error states, and still matches its mockup.

| # | Ticket | Build step | Depends on |
|---|---|---|---|
| [01](01-database.md) | Database schema + connection | 2 | — |
| [02](02-seed.md) | Seed script (PDF → text → plan) | 2 | 01 |
| [03](03-scoring-tests.md) | Scoring tests + edge-case decisions | 3 | — |
| [04](04-plans.md) | Plan server functions + plan screens | 2 | 01 |
| [05](05-verify-audit.md) | Audit log + score verification + Verify screen | 3, 5 | 01, 04 |
| [06](06-gemini.md) | Gemini client, prompt and parser | 4 | 03 |
| [07](07-run-ai-review.md) | Run AI review end to end | 4 | 05, 06 |
| [08](08-result.md) | Result calculation + Result screen | 6 | 05 |
| [09](09-actions-csv.md) | Action register + CSV export | 7 | 05 |
| [10](10-quality-check.md) | Quality-check script | 8 | 02, 07 |
| [11](11-plan-detail-gaps.md) | Plan detail: missing features | 3 | 04, 05 |
| [12](12-frontend-finish.md) | Frontend finish | 8 | 04, 05, 07, 08, 09, 11 |

**Suggested order:** 01 and 03 in parallel → 02, 04 → 05 → 06, 08, 09, 11 → 07 → 10 and 12.

## Decisions needed (from ARCHITECTURE.md §13)

| Decision | Blocks |
|---|---|
| Add the **(+)** columns from ARCHITECTURE.md §5? (recommended: yes) | 01 |
| Weight of a dimension where every item is N/A | 03 |
| Language of the CSV export | 09 |
| Turn on Vercel Deployment Protection for the pilot URL? | 12 |

## New libraries these tickets add

All are already listed in ARCHITECTURE.md §2: `drizzle-orm`, `drizzle-kit`, `@neondatabase/serverless`, `zod`, `@google/genai`, `vitest`, `pdfjs-dist` (seed script only), `tsx` (to run scripts).
