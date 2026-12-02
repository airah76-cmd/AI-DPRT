# 01 · Database schema + connection

**Build step:** 2 · **Depends on:** — · **Blocks:** 02, 04, 05, 07, 08, 09

## Goal
A Neon PostgreSQL database with all v1 tables, reachable from server functions through Drizzle.

## Scope
1. **Neon setup** — create the Neon project with a `main` branch (production) and a `dev` branch (local). Put `DATABASE_URL` in the local `.env` and in Vercel environment variables. Never commit it.
2. Install `drizzle-orm`, `drizzle-kit`, `@neondatabase/serverless`.
3. `drizzle.config.ts`.
4. `src/db/schema.ts` with the five tables in ARCHITECTURE.md §5:
   - `plans`, `reviews`, `criterion_scores`, `actions`, `audit_log`
   - enums: score status `pending · accepted · edited`; action status `Not started · In progress · Done`
   - unique index on `criterion_scores (review_id, criterion_id)`
   - foreign keys with `ON DELETE CASCADE` from reviews → plans, and scores/actions → reviews
5. Fields the current screens already use but ARCHITECTURE.md §5 does not list (check against `src/data/types.ts`):
   - `reviews.policy_confirmed` (boolean), `reviews.policy_reference_location` (text null)
   - `criterion_scores.quote_check` (`found · page-mismatch · none`), `criterion_scores.quote_check_note`
   - `reviews.kind` (`ai · manual`) for ticket 11's manual scoring
6. `src/db/client.ts` — Neon HTTP driver + Drizzle; imported by server code only.
7. Generate the first migration into `drizzle/`, commit it, apply it to the Neon `dev` branch, then `main`.
8. npm scripts: `db:generate`, `db:migrate`.

## Done when
- [ ] Migration applied on both Neon branches; tables visible in the Neon console
- [ ] `src/db/schema.ts` types line up with `src/data/types.ts` (or the types are derived from the schema)
- [ ] `npm run typecheck` and `npm run build` pass
- [ ] No secret is committed; `.env.example` lists every variable

## Decision needed
Add the **(+)** columns from ARCHITECTURE.md §5 (recommended: yes).
