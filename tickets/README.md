# AI-DPRT — Build tickets (MVP v1)

12 tickets covering build steps 2–8 of [`BRIEF.md`](../BRIEF.md) §10, plus the screen work needed to take the six existing screens from sample data to real data.

**Where things stand (2 Dec 2026):** the six screens, `src/rubric.ts` and `src/scoring.ts` exist and match the mockups in [`mockup/`](../mockup/). All data is sample data held in the browser (`src/data/store.ts`). There is no database, no Gemini call, no tests and no seed PDF yet.

**Rules for every ticket**
- A ticket that touches a screen is done only when that screen works on real data, shows loading / saving / error states, and still matches its mockup.
- Every ticket has a **How to test** section in plain language (BRIEF.md §9.6).
- No deleting files or data without asking first (BRIEF.md §9.4).
- **Every ticket goes through the review loop in [`CLAUDE.md`](../CLAUDE.md):** build on its own branch → self-check → code review by the `code-reviewer` agent (**Sonnet**) → fix → review again until **CLEAN** → plan owner's OK → merge. Review reports are kept in [`reviews/`](reviews/).

| # | Ticket | Build step | Depends on |
|---|---|---|---|
| [01](01-database.md) | Database schema + connection | 2 | — |
| [02](02-seed.md) | Seed script (PDF → text → plan) | 2 | 01 + seed PDF |
| [03](03-scoring-tests.md) | Scoring tests + edge-case decisions | 3 | — |
| [04](04-plans.md) | Plan server functions + plan screens | 2 | 01 |
| [05](05-verify-audit.md) | Audit log + manual review + Verify screen | 3, 5 | 01, 04 |
| [06](06-gemini.md) | Gemini client, prompt and parser | 4 | 03 |
| [07](07-run-ai-review.md) | Run AI review end to end | 4 | 05, 06 |
| [08](08-result.md) | Result calculation + Result screen | 6 | 05 |
| [09](09-actions-csv.md) | Action register + CSV export | 7 | 05, 07 |
| [10](10-quality-check.md) | Quality-check script | 8 | 02, 07 |
| [11](11-plan-detail-gaps.md) | Plan detail: edit details, full text | 3 | 04, 05 |
| [12](12-frontend-finish.md) | Frontend finish + README | 8 | 04, 05, 07, 08, 09, 11 |
| 13 | AI review with Claude instead of Gemini | — | **Closed, not merged** (5 Dec 2026): the app keeps Gemini. The code stays on branch `ticket/13-claude-review` |
| [14](14-result-redesign.md) | Result screen redesign for the demo | — | 08, 12 |

**Order**

1. **01** and **03** (can run in parallel)
2. **02** and **04**
3. **05**: a manual review makes Verify, Result and audit testable without Gemini
4. **06**, **08** and **11**
5. **07**: Deployment Protection is on (decided 3 Dec 2026)
6. **09**: needs draft actions from 07
7. **10** and **12**

## Decisions

| Decision | Status | Needed by |
|---|---|---|
| Add the **(+)** columns from ARCHITECTURE.md §5 | **Decided: yes** | 01 |
| Use the Neon **WebSocket Pool** driver (the HTTP driver cannot run transactions) | **Decided: yes** | 01 |
| Weight of a dimension where every item is N/A | Decided: "not scored", weight not spread | 03 |
| Turn on Vercel Deployment Protection for the pilot URL | **Decided: yes**, Vercel Authentication for All Deployments, applied 3 Dec 2026 | 07 |
| Language of the CSV export | **Decided: English headings**, contents as written (3 Dec 2026) | 09 |
| Switch the AI review from Gemini to Claude | **Decided: no, keep Gemini** (5 Dec 2026). Ticket 13 closed unmerged; tickets 07 and 10 were checked live with Gemini | 13 |

## Inputs the plan owner provides

- `seed/pelan-pengurusan-bencana.pdf`: the public Seberang Perai plan (ticket 02)
- A Neon account and project (ticket 01)
- A Gemini API key and model name (ticket 06)

## New libraries these tickets add

`drizzle-orm`, `drizzle-kit`, `@neondatabase/serverless`, `zod`, `@google/genai`, `vitest`, `pdfjs-dist` (seed script only), `tsx` (to run scripts). All are in ARCHITECTURE.md §2 except `tsx`, which ticket 02 explains before adding it (BRIEF.md §9.3). Ticket 01 also adds `@types/node` (dev only: type definitions for `process.env`, no runtime code).
