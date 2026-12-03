# AI-DPRT — Architecture

**AI-Assisted Review of Local Authority Disaster Preparedness Plans (MVP v1)**
Companion to [`BRIEF.md`](BRIEF.md). The brief says *what* to build; this file says *how the pieces fit*.
If the two disagree, the brief wins — update this file.

> Guiding rule: **the AI drafts, the officer decides.**
> Every page shows: *"Draft for officer verification. Not an official assessment."*

---

## 1. System at a glance

```mermaid
flowchart LR
    Officer([PBT officer<br/>browser])

    subgraph Vercel["Vercel (one TanStack Start app)"]
        UI["Pages / UI<br/>(React, runs in browser)"]
        SF["Server functions<br/>(run on Vercel only)"]
        Scoring["scoring.ts<br/>pure calculation"]
        Rubric["rubric.ts<br/>v2.8 · 28 items · 8 CGs"]
        Prompt["prompts/review-v1.md<br/>+ review-schema.ts"]
    end

    Neon[("Neon PostgreSQL<br/>plans · reviews · criterion_scores<br/>actions · audit_log")]
    Claude["Anthropic Claude API<br/>(model from CLAUDE_MODEL)"]
    GitHub["GitHub repo<br/>(main branch)"]

    Officer <--> UI
    UI <-->|typed RPC| SF
    SF --> Scoring
    SF --> Rubric
    SF --> Prompt
    SF <-->|Drizzle ORM| Neon
    SF -->|plan text + rubric + prompt<br/>public/dummy text only| Claude
    GitHub -->|push to main = auto deploy| Vercel
```

**Key boundaries**

| Boundary | Rule |
|---|---|
| Browser ↔ server | The browser never sees `ANTHROPIC_API_KEY` or `DATABASE_URL`. All DB and AI calls are server functions. |
| App ↔ Claude | Only **public or dummy** plan text leaves the app (Claude is outside MyGovUC). |
| AI ↔ maths | Claude returns per-item scores and evidence only. **Totals, ratings, critical gaps and the cap rule are computed in code** (`scoring.ts`). |
| AI ↔ final result | AI scores are stored as `ai_*` fields. Only officer-confirmed `final_*` values feed the result. Nothing is auto-accepted. |

---

## 2. Tech stack

| Layer | Choice | Notes |
|---|---|---|
| Framework | **TanStack Start** (React + file-based routes + server functions) | One project for pages and server code. Deployed to Vercel via its Vercel/Nitro preset. |
| Language | **TypeScript** (strict) | Shared types between UI, server and DB. |
| Database | **PostgreSQL on Neon** | Serverless Postgres; use a Neon branch for risky schema changes. |
| DB access | **Drizzle ORM** 0.45 + `drizzle-kit` 0.31 migrations | Neon **WebSocket `Pool`** driver (`@neondatabase/serverless` 1.x via `drizzle-orm/neon-serverless`), opened and closed per request by `withDb()` in `src/db/client.ts`, as Neon's docs recommend for serverless functions. Not the HTTP driver: it cannot run the interactive transactions that `logChange()` needs. Node.js 22+ has a built-in `WebSocket`, so no `ws` package. Confirmed against the Neon and Drizzle docs at ticket 01 (Dec 2026). |
| Runtime AI | **Anthropic Claude** via `@anthropic-ai/sdk` (the official library; ticket 13 replaced Gemini) | Structured JSON output. Claude Opus 5.5 has no temperature setting. |
| Validation | **Zod** | One schema validates AI output *and* form input. |
| Tests | **Vitest** | Mainly for `scoring.ts` and the AI response parser. |
| Node types | `@types/node` (dev only) | Type definitions so TypeScript knows `process.env` in server code and scripts. No runtime code. |
| Seed tooling | Node script + a PDF text extractor (e.g. `pdfjs-dist`) | Runs **locally once**; never part of the deployed app. |
| Hosting / CI | **GitHub → Vercel** | Every push to `main` deploys. Secrets live only in Vercel env vars. |

Per brief rule 9.3, any library beyond this list is explained before it is added.

---

## 3. Folder structure

```
ai-dprt/
├── BRIEF.md
├── ARCHITECTURE.md
├── README.md                     # run locally + why each tool (step 8)
├── .env.example                  # DATABASE_URL, ANTHROPIC_API_KEY, CLAUDE_MODEL (placeholders only)
├── drizzle.config.ts
├── seed/
│   ├── pelan-pengurusan-bencana.pdf   # public Seberang Perai plan, 2018
│   └── seberang-perai.txt             # generated text with [p.N] markers
├── scripts/
│   ├── pdf-to-text.ts            # PDF → text with [p.N] page markers
│   ├── seed.ts                   # loads the seed plan into `plans`
│   ├── quality-check.ts          # step 8 checks (quotes, repeat-run stability, annexes)
│   ├── action-check.ts           # `npm run db:check-actions`: action register and CSV, rolled back
│   ├── result-check.ts           # `npm run db:check-result`: result and policy functions, rolled back
│   └── db-transaction-check.ts   # `npm run db:check-tx`: a failed transaction leaves no rows
├── drizzle/                      # generated SQL migrations (committed)
└── src/
    ├── rubric.ts                 # RUBRIC_VERSION, dimensions, sub-criteria, weights, CG flags
    ├── scoring.ts                # pure functions: dimension avg, points, overall, rating, cap, CGs
    ├── scoring.test.ts
    ├── db/
    │   ├── schema.ts             # Drizzle table definitions (section 5)
    │   ├── client.ts             # withDb(): Neon Pool + Drizzle per request (server only)
    │   └── types-check.ts        # compile-time check that schema.ts lines up with data/types.ts
    ├── ai/
    │   ├── claude.ts             # client, model from env, time limit, retry-once
    │   ├── build-prompt.ts       # review-v1.md + rubric.ts → system prompt
    │   ├── parse-review.ts       # Zod validation of the AI JSON + per-item flags
    │   └── quote-check.ts        # finds each quote in plan_text, checks the cited page
    ├── prompts/
    │   ├── review-v1.md          # Gem v2.8 instructions, adapted (section 7)
    │   └── review-schema.ts      # Zod schema + JSON schema sent to Claude
    ├── server/                   # server functions (createServerFn)
    │   ├── plans.ts
    │   ├── reviews.ts
    │   ├── scores.ts
    │   ├── actions.ts
    │   ├── export.ts
    │   └── audit.ts              # logChange() helper used by every update
    ├── routes/                   # pages (file-based routing)
    │   ├── __root.tsx            # layout + permanent disclaimer banner
    │   ├── index.tsx             # plan list
    │   ├── plans.new.tsx         # create plan + missing documents + paste text
    │   ├── plans.$planId.tsx     # plan detail, list of reviews, "Run AI review"
    │   ├── plans.$planId_.edit.tsx   # edit plan details (own page, not nested)
    │   ├── plans.$planId_.text.tsx   # full plan text with page markers
    │   ├── reviews.$reviewId.verify.tsx   # officer verify/edit, one card per sub-criterion
    │   ├── reviews.$reviewId.result.tsx   # score working, rating, CGs, missing docs, policy ref
    │   └── reviews.$reviewId.actions.tsx  # action register + CSV export
    └── components/
        ├── Disclaimer.tsx
        ├── CriterionCard.tsx
        ├── ScoreWorking.tsx
        └── ActionRow.tsx
```

---

## 4. The happy path, end to end

```mermaid
sequenceDiagram
    actor O as Officer
    participant UI as Browser UI
    participant S as Server functions
    participant DB as Neon (Drizzle)
    participant G as Claude

    O->>UI: 1. Create plan (PBT, title, year, missing docs)
    O->>UI: 2. Paste plan text with [p.N] markers
    UI->>S: createPlan()
    S->>DB: INSERT plans

    O->>UI: 3. Run AI review
    UI->>S: runAiReview(planId)
    S->>S: buildPrompt(review-v1.md + rubric.ts)
    S->>G: system prompt + plan text, JSON schema, no temperature setting
    G-->>S: JSON draft
    S->>S: Zod validate (retry once if invalid)
    S->>DB: INSERT reviews (rubric_version, prompt_version, model_name)<br/>INSERT 28 criterion_scores (status = pending)<br/>INSERT draft actions (status = draft)

    loop 4. For each of 28 sub-criteria
        O->>UI: Accept, or edit score/note
        UI->>S: acceptScore() / editScore()
        S->>DB: UPDATE criterion_scores + INSERT audit_log
    end

    O->>UI: 5. View result
    UI->>S: getResult(reviewId)
    S->>S: scoring.ts on final scores
    S->>DB: UPDATE reviews (overall_score, rating)

    loop 6. For each draft action (max 10)
        O->>UI: Confirm owner, deadline, resources, indicator, status
        UI->>S: updateAction()
        S->>DB: UPDATE actions + INSERT audit_log
    end

    O->>UI: 7. Export
    UI->>S: exportCsv(reviewId)
    S-->>O: review.csv, actions.csv
```

**Gates that keep the officer in control**

- The result page can show a *provisional* score from **verified items only** (AI scores of pending items are never used), but the review is only **complete** when all 28 items have `status ≠ pending`.
- Action drafting uses **final** scores (0–2), not AI scores. Actions the AI proposed for items the officer later raised to 3+ are flagged for the officer to keep or discard. Items the officer lowered to 0–2 that no action covers are listed as **uncovered**, and the officer can add an action for them (still at most 10).
- Discarding an action marks it `discarded`; rows are never deleted.
- There is no "accept all" button.
- A **manual review** (`kind = manual`, "Score manually") follows the same verify → result → actions path with no AI draft and no draft actions.

---

## 5. Data model

Based on brief section 6, with the small additions marked **(+)** needed to make the flow work. The (+) and (+t) additions were **confirmed** and built in ticket 01 (`src/db/schema.ts`, migration `drizzle/0000_init.sql`). Columns marked **(+t)** were added when the build tickets were checked against the current screens (`src/data/types.ts`).

```mermaid
erDiagram
    plans ||--o{ reviews : "has"
    reviews ||--|{ criterion_scores : "28 rows"
    reviews ||--o{ actions : "up to 10"
    audit_log }o--|| criterion_scores : "logs changes to"
    audit_log }o--|| actions : "logs changes to"
```

### `plans`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| pbt_name | text | |
| title | text | |
| year | int | |
| plan_text | text | Pasted text with `[p.N]` markers |
| missing_documents | jsonb `string[]` | Entered by the officer when the plan is created. AI-detected items are kept on the review. |
| policy_reference | text null | Copied from the review the officer confirms |
| created_at | timestamptz | |

### `reviews`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| plan_id | uuid FK → plans | One plan can have many reviews (needed for the repeat-run check) |
| **(+t)** kind | enum `ai · manual` | `manual` = "Score manually", no AI draft |
| rubric_version | text | e.g. `v2.8` |
| prompt_version | text null | e.g. `review-v1`; null for a manual review |
| model_name | text null | The model that wrote the draft: `CLAUDE_MODEL`, or the fallback model if Claude declined; null for a manual review |
| overall_score | numeric(5,2) null | Calculated in code from final scores |
| rating | text null | Strong / Established / Developing / Initial |
| **(+)** documents_reviewed | jsonb | From the AI output |
| **(+)** ai_missing_documents | jsonb `string[]` | Annexes/SOPs the AI found referenced but missing |
| **(+)** ai_policy_reference | text null | Flagged for the officer to confirm; the officer can correct it |
| **(+t)** policy_reference_location | text null | Where the plan cites it, e.g. `p.2` |
| **(+t)** policy_confirmed | boolean | true once the officer confirms or corrects it |
| **(+)** raw_ai_response | jsonb null | The validated JSON, kept for traceability; null for a manual review |
| created_at | timestamptz | |

### `criterion_scores`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| review_id | uuid FK → reviews | Unique on (review_id, criterion_id) |
| criterion_id | text | e.g. `3.2`, must exist in `rubric.ts` |
| ai_score | smallint null | 0–4; **null = N/A** |
| ai_quote | text | ≤ 25 words, original language |
| ai_location | text | Section + page |
| ai_note | text | |
| linked_agency | text null | e.g. `JKM` |
| **(+t)** quote_check | enum `found · page-mismatch · none` | Result of searching for the quote in `plan_text` (section 7) |
| **(+t)** quote_check_note | text | e.g. "Page mismatch: quote found on p.13" |
| **(+t)** ai_flags | jsonb `string[]` | Parser checks the item failed, e.g. `quote-too-long`, `missing-location`. Shown under the **Flagged** filter |
| final_score | smallint null | Set when accepted or edited |
| **(+)** final_is_na | boolean | Tells "officer chose N/A" apart from "not yet decided" |
| final_note | text | |
| status | enum `pending · accepted · edited` | |

### `actions`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| review_id | uuid FK → reviews | |
| criteria_addressed | jsonb `string[]` | e.g. `["3.2","4.2"]` |
| description | text | |
| owner | text | AI default: "to be confirmed by PBT" |
| deadline | date null | |
| resources | text | |
| indicator | text | |
| status | enum `Not started · In progress · Done` | |
| **(+)** confirmed | boolean | false = AI draft, true = the officer has confirmed it |
| **(+)** sort_order | int | Critical gaps first |
| **(+t)** discarded | boolean | true = the officer discarded it. Kept for the audit trail; left out of the register and CSV |

### `audit_log`
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| entity | text | `plan` · `review` (policy reference) · `criterion_score` · `action` |
| entity_id | uuid | |
| field | text | |
| old_value | text null | |
| new_value | text null | |
| changed_at | timestamptz | |

`entity` is a Postgres enum with the four values above.

**Built in ticket 01, beyond the columns above:** every `id` defaults to `gen_random_uuid()`; text columns filled in later default to `''` and jsonb lists to `[]`; foreign keys are `ON DELETE RESTRICT` (nothing cascades); indexes on `reviews.plan_id`, `actions.review_id` and `audit_log (entity, entity_id)`; check constraints keep `ai_score` and `final_score` in 0–4 and reject `final_is_na = true` together with a `final_score`.

v1 has no login, so the audit log records *what* changed and *when*, not *who*.
Every write goes through one helper, `logChange()`, inside the same DB transaction as the update.

---

## 6. Rubric and scoring engine

### `src/rubric.ts` — single source of truth
```ts
export const RUBRIC_VERSION = "v2.8";

type SubCriterion = { id: string; title: string; fourLooksLike: string; criticalGap?: `CG${number}` };
type Dimension   = { id: number; title: string; weight: number; items: SubCriterion[] };

export const DIMENSIONS: Dimension[] = [ /* 6 dimensions, 28 items, CG1–CG8 */ ];
```
- Weights: 20 · 20 · 20 · 15 · 15 · 10 (sum = 100, checked by a test).
- Critical items: 1.2 CG1 · 2.2 CG2 · 2.4 CG3 · 3.2 CG4 · 3.3 CG5 · 4.1 CG6 · 4.2 CG7 · 3.6 CG8.
- The same data is used to **build the prompt**, **validate AI output** (ids must match exactly) and **draw the UI**.

### `src/scoring.ts` — pure functions, no AI, no DB
| Function | Rule (brief section 7) |
|---|---|
| `dimensionAverage(scores)` | Mean of the 0–4 scores; N/A left out |
| `dimensionPoints(avg, weight)` | `(avg ÷ 4) × weight` |
| `overallScore(dims)` | Sum of the six dimension points, out of 100 |
| `baseRating(score)` | 80–100 Strong · 60–79 Established · 40–59 Developing · 0–39 Initial |
| `criticalGaps(scores)` | Critical items with a final score of 0 or 1 |
| `finalRating(score, gaps)` | If there is any critical gap, the rating is capped at **Developing** |
| `scoreWorking(...)` | Returns every step so the UI can **show the working** |

**Edge cases (decided in ticket 03, each with a test in `src/scoring.test.ts`):**
- **A dimension where every item is N/A:** shown as **"not scored"** and earns 0 points. Its weight is **not** spread over the other dimensions, so the overall score is still out of 100 and that dimension's weight cannot be earned.
- **Rounding:** scores are kept at full precision; only the display rounds, to 1 decimal place (`formatScore`). Rating bands use the full-precision score, so 79.96 shows as 80.0 but is rated Established.
- **A critical item marked N/A:** not a critical gap and does not trigger the cap rule, but it is listed in `criticalNotApplicable` and highlighted on the Result screen so the officer checks the reason.

---

## 7. Claude integration

```
review-v1.md  ──┐
rubric.ts ──────┼─► build-prompt.ts ─► system prompt
                │
plan_text ──────┴─────────────────────► user content
review-schema.ts ─► responseSchema (JSON) ─► Claude ─► parse-review.ts (Zod)
                                                          │ invalid → retry once → error shown to the officer
                                                          ▼ valid
                                                    save as AI draft
```

- **Server only.** `src/ai/*` is imported only by server functions.
- **Model:** `process.env.CLAUDE_MODEL`, never hard-coded. Stored on each review.
- **Settings:** medium effort, up to 20,000 tokens, and `output_config.format` with the JSON schema. Not streamed. If Claude's safety checks decline a plan, the model Anthropic recommends is tried (`fallbacks: "default"`, a beta feature) and its name is saved.
- **Prompt:** `review-v1.md` = Gem v2.8 instructions with STEP 4/5 filled from `rubric.ts` and OUTPUT FORMAT replaced by the schema. Change the prompt → new file (`review-v2.md`) and new `PROMPT_VERSION`.
- **Output schema (in summary):**
  ```ts
  {
    documents_reviewed: { title, edition?, pages? }[],
    missing_documents: string[],
    policy_reference: string | null,
    criteria: { id, score: 0|1|2|3|4|null, quote, location, linked_agency: string|null, note }[],  // exactly 28
    draft_actions: { description, criteria_addressed: string[], owner, indicator, target_date }[]  // ≤ 10
  }
  ```
  No totals, ratings or gap flags: the code calculates those.
- **Checks after parsing:** all 28 ids present with no extras; quotes no longer than 25 words; score ≥ 1 requires a quote and location. Failing items are kept but **marked for officer attention**, not quietly fixed.
- **Quote check (cheap, worth doing):** search for each `ai_quote` in `plan_text`, and check that the cited `[p.N]` is the page it appears on. Show "quote not found" or "page mismatch" badges on the verify screen. This also feeds the step 8 quality check.
- **Timeouts:** 270 s for the whole review, both tries together, inside the Vercel `maxDuration` of 300 s. The screen shows a running state.

---

## 8. Pages

| Route | Purpose | Main server functions |
|---|---|---|
| `/` | List of plans and their latest review status | `listPlans` |
| `/plans/new` | Create a plan, list missing annexes/SOPs, paste text | `createPlan` |
| `/plans/$planId` | Plan details, past reviews, **Run AI review**, **Score manually** (step 3) | `getPlan`, `runAiReview`, `createManualReview` |
| `/plans/$planId/edit` | Edit plan details; warns if the plan has reviews | `getPlan`, `updatePlan` |
| `/plans/$planId/text` | The whole plan text, with page markers | `getPlan` |
| `/reviews/$reviewId/verify` | 28 cards grouped by dimension: AI score, quote, location, note, badges; Accept / Edit | `getReview`, `acceptScore`, `editScore` |
| `/reviews/$reviewId/result` | Score working, rating, cap rule, critical gaps, missing documents, policy reference | `getResult`, `confirmPolicy`, `correctPolicy` |
| `/reviews/$reviewId/actions` | Action register: confirm or edit each action, CSV export | `listActions`, `addAction`, `updateAction`, `discardAction`, `exportCsv` |

The root layout shows the **disclaimer banner** on every page.

---

## 9. Security and data handling

- Secrets live only in Vercel environment variables (and a local `.env` that git ignores). The repo contains only `.env.example`.
- Only public or dummy plans are used, because Claude is outside MyGovUC. The plan creation form shows this reminder.
- There is no login in v1. The deployed URLs sit behind Vercel Deployment Protection (Vercel Authentication, All Deployments), so only people given access or a Shareable Link can open them (section 13, question 3).
- No PDF upload in the app (out of scope), which also removes a whole class of upload risks.

---

## 10. Environments and deployment

| Env | Database | AI key | Deploy |
|---|---|---|---|
| Local | Neon dev branch | Personal test key in `.env` | `npm run dev` |
| Preview | Neon dev branch | Vercel env var (Preview) | Automatic on push to any other branch |
| Production | Neon `production` branch | Vercel env var (Production) | Automatic on push to `main` |

Neon project **AI-DPRT** (`aws-ap-southeast-1`, Postgres 18) has two branches: `production` (the default branch, used by the Production deployment) and `dev` (local `.env` and every Preview deployment). The Neon branch `production` is not the git branch `main`.

Migrations: `npm run db:generate` (`drizzle-kit generate`), commit the SQL in `drizzle/`, then `npm run db:migrate` (`drizzle-kit migrate`) against `dev` first, then `production`. `db:migrate` uses `DATABASE_URL_UNPOOLED` (the direct connection) because Neon's pooler runs in transaction mode; the app uses the pooled `DATABASE_URL`. Never `drizzle-kit push`. Try risky changes on a Neon branch first.

---

## 11. Build steps mapped to the architecture

| Step (brief section 10) | Adds |
|---|---|
| 1. Setup + hello deploy | TanStack Start skeleton, `__root.tsx` with disclaimer, GitHub, Vercel |
| 2. DB + seed | `db/schema.ts`, migrations, `scripts/pdf-to-text.ts`, `scripts/seed.ts` |
| 3. Rubric + scoring + manual screen | `rubric.ts`, `scoring.ts` + tests, `createManualReview`, verify screen in manual mode |
| 4. AI review | `ai/*`, `prompts/*`, `runAiReview` |
| 5. Verify/edit + audit | Accept/edit on the verify screen, `audit.ts` |
| 6. Result summary | Result page, `ScoreWorking` |
| 7. Actions + CSV | Actions page, `export.ts` |
| 8. Quality + README | `scripts/quality-check.ts`, README, final deploy |

## 12. Quality checks (definition of done)

`scripts/quality-check.ts` runs on the seed plan and prints:
1. **Quote accuracy:** samples 10 items with score ≥ 1 and checks each quote and page against `plan_text` (target ≥ 9/10; the officer confirms by hand).
2. **Stability:** runs the review twice and reports the number of items whose score changed.
3. **Missing annexes:** confirms that Lampiran A–V appear in `ai_missing_documents`.
4. **Sense check:** the overall score and rating, compared with the earlier manual 28/100 Initial (on the v2.6 rubric, so expect it to be somewhat higher).

---

## 13. Open questions

The build tickets are in [`tickets/`](tickets/README.md), mapped to section 11.

1. ~~A dimension where every item is N/A: how should its weight be handled?~~ **Decided: "not scored", 0 points, weight not spread** (ticket 03, section 6).
2. ~~Should the **(+)** and **(+t)** columns in section 5 be added?~~ **Decided: yes** (ticket 01).
3. ~~Turn on Vercel Deployment Protection for the pilot URL?~~ **Decided and applied (3 Dec 2026):** Vercel Authentication for **All Deployments** (free on the Hobby plan), so every URL, production included, needs a Vercel login. Pilot officers get in with a Shareable Link from the deployment page; Hobby allows only one outside person to be added by name.
4. ~~Language of the CSV export?~~ **Decided (3 Dec 2026): English headings**, status words and disclaimer; quotes, notes and actions stay as written (ticket 09).
5. ~~Neon driver: WebSocket `Pool` or HTTP?~~ **Decided: WebSocket `Pool`** via `drizzle-orm/neon-serverless`, confirmed against current Neon/Drizzle docs (ticket 01). Changes and their audit rows save in one transaction (section 2).
