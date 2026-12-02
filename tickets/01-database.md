# 01 · Database schema + connection

**Build step:** 2 · **Depends on:** — · **Blocks:** 02, 04, 05, 07, 08, 09, 11

## Goal
A Neon PostgreSQL database with all v1 tables, reachable from server functions through Drizzle, with transactions working.

## Scope
1. **Neon setup** — Neon project **AI-DPRT** with a `production` branch (the default branch) and a `dev` branch (local and previews). Both already exist.
2. **Environment variables** — never commit them.
   | Where | `DATABASE_URL` points to |
   |---|---|
   | Local `.env` | Neon `dev` branch |
   | Vercel **Preview** environment | Neon `dev` branch (every pushed branch gets a preview deployment) |
   | Vercel **Production** environment | Neon `production` branch |
3. **Driver** — install `drizzle-orm`, `drizzle-kit`, `@neondatabase/serverless`. Use the **WebSocket `Pool` driver** (`drizzle-orm/neon-serverless`), not the HTTP driver: the HTTP driver cannot run the interactive transactions that `logChange()` needs (ticket 05). Open the pool per request and close it at the end, as Neon recommends for serverless functions. *Confirm against current Drizzle/Neon docs before building.*
4. `drizzle.config.ts`.
5. `src/db/schema.ts` with the five tables in ARCHITECTURE.md §5, **including every (+) column**:
   - `plans`, `reviews`, `criterion_scores`, `actions`, `audit_log`
   - enums: review kind `ai · manual`; score status `pending · accepted · edited`; quote check `found · page-mismatch · none`; action status `Not started · In progress · Done`; audit entity `plan · review · criterion_score · action`
   - unique index on `criterion_scores (review_id, criterion_id)`
   - foreign keys reviews → plans, scores/actions → reviews (no cascade deletes; v1 never deletes plans or reviews)
6. `src/db/client.ts` — server code only.
7. Update ARCHITECTURE.md §2 and §5 if anything changes while building.
8. Generate the first migration into `drizzle/`, commit it, apply it to the Neon `dev` branch, then `production`.
9. npm scripts: `db:generate`, `db:migrate`.

## Done when
- [ ] Code review (Sonnet) is **CLEAN**, recorded in `reviews/01-review.md`
- [ ] Migration applied on both Neon branches; tables visible in the Neon console
- [ ] A test transaction (update + insert, then forced error) leaves no rows behind
- [ ] `src/db/schema.ts` types line up with `src/data/types.ts` (or the types are derived from the schema)
- [ ] Vercel Preview and Production each point at the right Neon branch
- [ ] `npm run typecheck` and `npm run build` pass
- [ ] No secret is committed; `.env.example` lists every variable

## How to test
1. Run `npm run db:migrate`. It should finish without errors.
   Then run `npm run db:check-tx`. It should print `PASS`: a transaction that updates, inserts and then fails left no rows behind.
2. Open the Neon console → `dev` branch → Tables. You should see the five tables.
3. In Vercel → Project → Settings → Environment Variables, check `DATABASE_URL` has a different value for Preview and Production.
4. Search the repo on GitHub for `postgresql://`. Only `.env.example` should match.

## Decisions (confirm before starting)
- Add the **(+)** columns from ARCHITECTURE.md §5 — **decided: yes** (needed by tickets 05–09).
- Use the Neon **WebSocket Pool** driver instead of the HTTP driver — **decided: yes** (needed for transactions; confirmed against current Neon/Drizzle docs).
