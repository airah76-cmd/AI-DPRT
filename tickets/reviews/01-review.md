# Ticket 01 · Code review

## Round 1

**CLEAN** (round 1)

Two Done-when items need the plan owner and can't be shown from the code: the migration on both Neon branches, and the Vercel env values. Item 1 below is the only thing close to a real finding, and it is not a defect in this branch.

**Checks**
- `npm run typecheck`: pass. There were no error lines, and this includes the `src/db/types-check.ts` type assertions.
- `npm test`: no `test` script exists (`Missing script: "test"`). Ticket 01 doesn't require one. The transaction check is `npm run db:check-tx`, which I did not run because it needs a database.
- `npm run build`: pass.

**Findings**

| # | Severity | File:line | Problem | Fix |
|---|---|---|---|---|
| 1 | minor | `C:\Users\nooraidah.abdullah\Documents\ai-dprt\tickets\reviews\` | `01-review.md` doesn't exist yet. Ticket 01 requires it before it can be marked done. | The builder saves this report as `## Round 1` in `tickets/reviews/01-review.md`, as CLAUDE.md step 6 says. |

> **Builder note on #1:** fixed. This file is that record.

**Done when**
- Code review CLEAN and recorded: not met yet. Round 1 is CLEAN, but the file hasn't been saved.
- Migration applied on both Neon branches, tables visible in the console: cannot tell. `drizzle/0000_init.sql` is a generated file and matches the schema. It has five enums, five tables and the FKs with `ON DELETE restrict`. It has the unique index on `(review_id, criterion_id)` and extra CHECK constraints, with no drops or destructive statements. The plan owner has to confirm it was applied on `dev` and then `production`.
- Test transaction leaves no rows behind: met by design, but I did not run it. `scripts/db-transaction-check.ts` does an insert, an update and an audit insert, forces an error, then checks that the plan and audit rows are gone. It uses `withDb` and the `Pool` driver. The plan owner should run `npm run db:check-tx` and see PASS.
- `schema.ts` types line up with `types.ts`: met. `src/db/types-check.ts` asserts the enums, the columns and the field types at compile time. Typecheck passes, and the intended differences are documented in the file.
- Vercel Preview and Production point at the right Neon branches: cannot tell. This is an external setting.
- `typecheck` and `build` pass: met.
- No secret committed, and `.env.example` lists every variable: met.
  - `.env` and `.env.*` are gitignored, with `!.env.example` kept.
  - The only `postgresql://` matches in the branch are placeholders in `.env.example`, plus one line of text in the ticket.
  - `.env.example` lists `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `GEMINI_API_KEY` and `GEMINI_MODEL`.

**What I checked**
- **Security**
  - `src/db/client.ts` imports `@tanstack/react-start/server-only`, so the build fails if browser code imports it.
  - The missing `DATABASE_URL` error prints only the variable name.
  - No raw SQL is built from user input. The only `sql` use is static CHECK constraints.
  - There are no server functions in this ticket, so there is nothing to validate with Zod yet.
- **Driver**
  - `client.ts` uses the WebSocket `Pool` from `drizzle-orm/neon-serverless`.
  - It opens the pool per request and calls `pool.end()` in `finally`.
  - It has an error handler on the pool.
- **No deletes**
  - Every FK is `onDelete: 'restrict'`.
  - `actions.discarded` is a flag, as the brief requires.
- **Migrations**
  - The scripts are `drizzle-kit generate` and `drizzle-kit migrate`. There is no `push`.
  - `drizzle.config.ts` prefers the unpooled URL for migrations and falls back to `DATABASE_URL`.
- **Schema against ARCHITECTURE.md §5**
  - The (+) and (+t) columns on plans, reviews, criterion_scores and actions are present.
  - `audit_log` has `entity`, `entity_id`, `field`, `old_value`, `new_value` and `changed_at`.
- **Officer control**
  - `reviews.overall_score` and `rating` are nullable columns documented as calculated in code, and `rating` is typed with `Rating` from `scoring.ts`.
  - The schema has no auto-accept default; `status` defaults to `pending`.
- **Scope**
  - The new libraries (`drizzle-orm`, `drizzle-kit`, `@neondatabase/serverless`, `@types/node`) are the ones the ticket calls for, apart from `@types/node`, which the DB scripts need.
  - The `tsconfig` changes (scripts and `drizzle.config.ts` included, `allowImportingTsExtensions`, node types) support the DB scripts.
  - The ARCHITECTURE.md and tickets/README.md edits match the ticket's step 7.
