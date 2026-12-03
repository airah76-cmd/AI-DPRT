# Review — ticket 08

## Round 1

**CLEAN**, round 1.

**Checks**
- `npm run typecheck`: pass.
- `npm test`: pass. 9 files, 97 tests.
- `npm run build`: pass.
- I did not run `scripts/result-check.ts` (`npm run db:check-result`), because it touches the database and I'm limited to the three checks.

**Findings**
No blocking or should-fix findings.

| # | Severity | File:line | Problem | Fix |
|---|---|---|---|---|
| 1 | minor | `src/routes/reviews.$reviewId.result.tsx:270` | The "Sense check" text is hard-coded. It is carried over from the mockup and is not real data. | Leave it or note it. It does not affect any result. |
| 2 | minor | `src/server/results.ts:11-17` | `getResult` is a POST that writes `overall_score` and `rating` when a review opens. This is the plan owner's decision, recorded in the ticket. | None needed. |

**Done when**
- Code review is CLEAN and recorded in `reviews/08-review.md`: pending. This report is that review. The builder must save it as the Round 1 section.
- Mockup scores give 24.2 / 100, Initial, 5 of 8 critical gaps: met in the unit test. `src/lib/result-view.test.ts:21-33` gives overall 24.1875, which is saved as 24.19 and Initial. I did not run the screen myself. The "5 of 8 gaps" figure is not asserted in the lines I read, so I'm relying on the test's name.
- Changing a final score on Verify changes the result: met. The test at `result-view.test.ts:36` covers 4.2 going from 0 to 3. The route uses `preload: false` and `gcTime: 0`, so it never shows a stale result.
- `overall_score` and `rating` are saved only once the review is complete: met. `resultToSave` returns null unless `progress.complete`. The save runs in one transaction under a row lock, writes only when the value changed, and writes `audit_log` rows in that transaction.
- Policy confirm/correct survives a reload and is in `audit_log`: met by the code. `savePolicy` saves the review, the plan and their audit rows in one transaction. It also guards against stale confirms and logs only fields that changed.
- Screen still matches its mockup: cannot tell. I did not run the dev server, so I checked the layout against the ticket only. The provisional banner, the "–" for items not yet verified, the error and saving states, and the disabled Export CSV button are all present.

**What I checked**
- **Security:** `result-store.ts` imports `server-only`. The route imports only the server functions and the pure `lib/result-view`. Every server function validates with Zod, and UUIDs are checked. All queries go through Drizzle with no raw SQL. Errors shown on screen are generic messages.
- **Audit and data loss:** nothing is deleted. There is no migration in the diff. The result save and the policy changes both write audit rows in the same transaction.
- **Officer control:**
  - Scoring uses verified final scores only. `verifiedScores` omits pending items, so AI scores are never used.
  - The score, rating, cap and gaps come from `scoring.calculate`.
  - Complete means all 28 items are verified.
  - Critical items that are pending, N/A or not gaps are shown separately.
  - There is no "accept all".
- **Policy logic:**
  - A correction counts as confirmed, clears the old location and is copied to the plan.
  - Confirming "None found" never clears the plan's reference.
  - Confirm is rejected if the reference changed since the officer saw it.
- **Scope:** the removed `data/store.ts` mock functions (`confirmPolicy`, `progress`) have no remaining users, and typecheck passes. The extra files (`scripts/result-check.ts`, the ARCHITECTURE.md and ticket "Decisions" edits) are in scope. No new libraries were added. `scripts/set-vercel-env.mjs` is untracked and not in the branch.

> **Builder note on #1:** Accepted. The mockup has this text and it names the Seberang Perai plan. It does appear on every plan's result; worth revisiting in ticket 12.

> **Builder note on #2:** No change, as decided.

> **Builder note on Done when:** The five gap codes are asserted in `result-view.test.ts`. The database check passed on the Neon `dev` branch and rolled back. In the browser (built app, `dev` branch) a dummy review showed 24.2 / Initial / 5 of 8, then 27.0 / 4 of 8 after 4.2 went from 0 to 3; confirm survived a reload. The review itself was entered as an AI review, not a manual one; the manual path is covered by the database check.
