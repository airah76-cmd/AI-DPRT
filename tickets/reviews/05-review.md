# Ticket 05 · Code review

## Round 1

**CLEAN** (round 1)

Checks, with real output:
- `npm run typecheck`: pass.
- `npm test`: pass, 5 files and 47 tests.
- `npm run build`: pass.
- I did not run `npm run db:check-review`. It writes to the dev database, which I'm not allowed to touch. The "failed update writes no audit row" item rests on code reading plus that script.

Findings (none blocking, none should-fix):

| # | Severity | File:line | Problem | Fix |
|---|---|---|---|---|
| 1 | minor | src/server/review-store.ts, `createManualReviewIn` (the open-review lookup and the insert transaction) | The "reuse an unfinished manual review" check runs outside the insert transaction. Two simultaneous requests, for example from two tabs, could each create a manual review. The button is disabled while a request is in flight, so this is unlikely. | Optional: lock the plan row (`select ... for update`) inside one transaction that does both the check and the insert. |
| 2 | minor | src/routes/reviews.$reviewId.verify.tsx, `onEdit` (the Change button) | The ticket says "Change" re-opens a verified item "(logged)". Clicking Change only opens the form. The audit rows are written when the officer saves the new value, one per changed field. Nothing is lost, but the re-open itself writes no row. | Accept this as is, or log a `status` change on re-open. |

> **Builder note on #1:** Kept as is. The worst case is a second, empty manual review on the same plan. It is visible in the Reviews table and does not affect the other review's scores. Every review is kept, so nothing is lost. The button is disabled while a request is running, so this needs two tabs clicked at the same moment. If it is ever seen in the pilot, the fix is the one the reviewer suggests.

> **Builder note on #2:** Kept as is on purpose. The plan owner chose this before the build (approach question 1). Change only opens the form. The item stays verified until the officer saves, and the save logs each changed field (score, N/A, note, status). Logging a re-open would set the item back to pending, so an officer who clicked Change and then Cancel would lower the progress bar.

Done when:
- Code review CLEAN, recorded in `reviews/05-review.md`: the verdict is CLEAN. The file must be written by the caller, because I may not create files.
- A manual review can be created and all 28 items scored: met in code. `createManualReviewIn` makes 28 pending rows with no AI data, and the Verify screen is wired up for manual scoring. Not run in a browser.
- Accepting and editing survive a reload: met. Saves go to the database and `getReview` loads from it.
- One `audit_log` row per changed field, with old and new values: met. `diffFinal` and `logChanges` do this, and `score-rules.test.ts` covers it.
- If the update fails, no audit row is written: met. The update and the audit insert share one `db.transaction`, and `review-check.ts` has a case for it. I did not run that script.
- An edit without a note is refused by the server: met. `editScoreIn` calls `checkEdit` before touching the database, and the Zod `editInputSchema` is on the server function.
- Screen still matches its mockup: cannot tell. I did not compare it with `Verify.dc.html`. The code keeps the dimension nav with counts, the All, Pending and Flagged filters, the progress bar, the pills, the "4 looks like" text and the previous and next links.

Carried from the ticket 04 review:
- `createPlan` now saves the plan and a `plan` / `created` audit row in one transaction.
- `progressOf` now requires all 28 rubric items, and a test covers a review with only 27 rows.
- All 28 score rows are created in one transaction.

What I checked:
- Security:
  - `src/db/*` is used only through `withDb` in server code.
  - `review-store.ts` imports `@tanstack/react-start/server-only`.
  - Every server function validates its input: Zod schemas for UUIDs, rubric ids, a score of 0 to 4 or null, and a note of at most 2000 characters.
  - There is no raw SQL.
  - Error messages are generic strings.
- Audit trail:
  - Every write (plan, review, score) calls `logChange` or `logChanges` with the same `tx`.
  - Nothing is deleted.
  - There are no migrations in the diff.
- Officer control:
  - There is no accept-all.
  - Accept is refused on manual reviews.
  - The N/A path sets `final_is_na`.
  - The card shows "logged" only after a successful save, and failures show an error and keep the form.
  - The review is complete only when all 28 rubric items are verified.
  - No scoring is done in the UI.
- Failure cases: a bad id returns not-found, an empty note is refused, and the save failure and start-review failure messages show on screen. Flagged also covers `ai_flags` and page mismatch, and the card lists the reasons.
- Scope: no new libraries. The extra script `scripts/review-check.ts` and the `db:check-review` npm script in `package.json` are acceptable.
