# Ticket 11 review

## Round 1

CLEAN (round 1)

Checks
- typecheck: pass
- npm test: pass (11 files, 106 tests)
- build: pass
- I did not run `npm run db:check-plan`. It touches the database, which I'm not allowed to do.

Findings (no blocking or should-fix)

| # | Severity | File:line | Problem | Fix |
|---|---|---|---|---|
| 1 | minor | src/server/plans.ts (`updatePlan` handler) | The `.validator` is only an identity cast. Zod runs inside `updatePlanIn`, so `changes` is still validated. A malformed body such as `data: null` would throw at `data.planId` and return a generic error rather than a field error. No leak or data risk. | Optionally use `z.object({ planId: z.string().max(100), changes: z.unknown() })` as the validator, as `getPlan` does. |
| 2 | minor | src/lib/plan-changes.ts `comparable` | Whitespace-only edits to the ends of text fields are not counted as changes. This is intended and tested. | None. |

Done when
- Code review CLEAN, recorded in `reviews/11-review.md`: not met yet. The builder must save this report there.
- Plan edits survive a reload and are in `audit_log`: cannot tell by running it. `updatePlanIn` writes the update and one `audit_log` row per changed field in the same transaction (`logChanges(tx, 'plan', …)`), with a row lock. The edit page opens with `gcTime: 0` and the cache is cleared after a save. `scripts/plan-check.ts` covers this with a rolled-back transaction, but I did not run it.
- Full text readable for the 17-page seed plan: met in code and tests. `textSections` has a test showing pages 1 to 17 of the seed file, and the text page renders every section with its `[p.N]` heading.
- Screen still matches its mockup: cannot tell, because I did not run the dev server or see the mockup. The changes to the existing screen are small: an Edit button in the header and a View full text link.

Other ticket requirements
- The edit form reuses the New plan fields and validation through the shared `PlanForm`. It shows a warning when the plan has reviews, and the warning says what changes live. `updatePlan` logs every changed field with `entity = plan`, including the full old and new plan text.

What I checked
- Ticket scope against the full diff. The 19 files all fall within it: edit page, text page, `updatePlan`, shared form and styles.
- No new libraries.
- `src/db/*` is imported only from `server/`, and `plan-store.ts` has the `server-only` import.
- Input is checked with `planChangesSchema` (Zod) on the server, the planId is checked against a UUID pattern, and an unknown plan returns "no longer exists".
- No raw SQL, nothing is deleted, and no migration is involved.
- Audit rows share the update's transaction. Unchanged edits log nothing, and a failed validation saves nothing.
- Not-found and error components are present on both new routes.
- Scoring is untouched, so no officer-control rule is affected.

### Builder notes (not part of the reviewer's report)
- Finding 1: noted, not changed. Only a hand-made request can reach it; it fails without saving anything. `createPlan` (ticket 04) has the same pattern.
- Finding 2: no action, intended.
- Walked through by the builder on Neon `dev`: `npm run db:check-plan` passes; a year edit on the dummy plan survived a reload and has one `audit_log` row; the warning shows; pages 1 to 17 are readable; Plan detail has the mockup's Edit button and View full text link.
