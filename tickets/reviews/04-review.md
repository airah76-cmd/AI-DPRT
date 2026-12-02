# Ticket 04 · Code review

## Round 1

**CLEAN** (round 1)

**Checks**
- `npm run typecheck`: pass.
- `npm test`: pass (4 files, 36 tests).
- `npm run build`: pass. `DATABASE_URL` appears only in `.output/server/_ssr/plans-*.mjs`. It does not appear anywhere under `.output/public`. `src/db/client.ts` also imports `@tanstack/react-start/server-only`, so a browser import would fail the build.

**Findings** (no blocking or should-fix)

| # | Severity | File:line | Problem | Fix |
|---|---|---|---|---|
| 1 | minor | `src/server/plans.ts:149-152` | `createPlan` inserts the plan with no `audit_log` row. The old browser store logged "plan created". `logChange()` does not exist until ticket 05, so this cannot be done in ticket 04. | Carry it into ticket 05. Make `createPlan` call `logChange` inside one `db.transaction` with the insert. |
| 2 | minor | `src/lib/review-summary.ts:19` | `complete` is true when all rows that exist are verified (`scores.length > 0 && done === total`). A review with fewer than 28 rows would show as Complete. BRIEF §9.5 says complete means all 28 verified. No such review can exist yet. | Require `total === 28` (the rubric criteria count), or check it when reviews are created in tickets 05 and 07. |
| 3 | minor | `src/server/plans.ts:142-143` | The `createPlan` validator is a pass-through. Zod runs in the handler through `safeParse`, so input is still validated before use and invalid input returns field errors. | None needed. Optionally validate in `.validator` for consistency with `getPlan`. |

> **Builder note on #1:** Carried into ticket 05: when `logChange()` exists, `createPlan` should write its insert and a `plan` / `created` audit row in one transaction.

> **Builder note on #2:** Carried into tickets 05 and 07: both create all 28 score rows in one transaction, so a partial review cannot be saved. Ticket 05 should also make `progressOf` require all 28 rubric items before a review counts as complete. Not changed here, because no review rows exist yet and the review is already CLEAN.

> **Builder note on #3:** Kept as is on purpose. A pass-through validator lets `createPlan` return field messages (`{ ok: false, errors }`) for the form to show next to each field, instead of throwing an error.

**Done when**
- Review recorded as CLEAN in `reviews/04-review.md`: pending. The caller must write this file; I did not.
- A created plan persists across reload and devices: cannot tell. I did not run the app. The code is correct: `createPlan` inserts through `withDb`, and `getPlan` and `listPlans` read from the database.
- The seeded plan shows on `/`: cannot tell, same reason. The list reads from the database.
- The browser never receives `DATABASE_URL`: met. See the build check above.
- Loading, empty and error states on all three screens: met in code. `/` has `pendingComponent`, `errorComponent` with retry, and the "No plans yet" state with a New plan button. `/plans/$planId` has the same loading and error components plus a "Plan not found" page. A non-UUID id returns null and a missing row returns null, and both lead to not found. `/plans/new` has a Saving… state, a disabled button while saving, field errors from the server, and an alert banner for a failed save.
- Screens still match their mockups: cannot tell. I did not run the app. The markup was kept. The SampleDataNote was removed and the Run AI review button is disabled and labelled "step 4", which fits the ticket.

Also met:
- The year-blank message "Enter a year such as 2018." comes from the shared schema.
- The repeat-run check runs from database data (`aiScoreDifferences`), with tests.
- Totals and ratings are computed by `calculate()` in `scoring.ts` from final scores. The AI score is never used for the result.

**What I checked**
- Security: the three server functions in `src/server/plans.ts` are the only code importing `src/db`. `getPlan` validates with Zod, and `createPlan` validates by `safeParse` in the handler. All queries use Drizzle, with no raw SQL. Error screens show generic text with no stack, SQL or keys.
- Data loss: nothing is deleted, there is no migration, and no `drizzle-kit push`.
- Officer control: no accept-all, nothing auto-accepted, and scoring comes only from `scoring.ts`.
- Scope: the only new library is `zod`, which the ticket requires. The `addPlan` removal from `store.ts` is consistent with the ticket.
- Tests: `plan-schema.test.ts` and `review-summary.test.ts` cover the shared validation and the summary logic.
