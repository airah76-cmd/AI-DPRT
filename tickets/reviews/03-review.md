# Ticket 03 · Code review

## Round 1

**CHANGES NEEDED** (round 1; one should-fix, otherwise sound)

**Checks** (run on ticket/03-scoring-tests, working tree clean)
- typecheck: pass
- test: pass (2 files, 21 tests)
- build: pass

**Findings**

| # | Severity | File:line | Problem | Fix |
|---|---|---|---|---|
| 1 | should fix | src/routes/plans.$planId.tsx:165 | The plan page's review history still shows the overall score as `result.overall.toFixed(1)`. The new rounding decision says all display goes through `formatScore` (ARCHITECTURE.md §6). Today the output is identical, but a second rounding path stays and can drift. The ticket's "Result screen still shows the same score" check is not affected. | Import `formatScore` from `../scoring` and use `formatScore(result.overall)`. |
| 2 | minor | tickets/reviews/ | `reviews/03-review.md` does not exist yet. The ticket says the CLEAN review must be recorded there. This is a bookkeeping step for the caller after the final round, not a code defect. | Record the review there once it comes back CLEAN. |

**Done when**
- Code review CLEAN, recorded in reviews/03-review.md: not met yet. This is round 1 with one should-fix, and the file is not written.
- `npm test` passes: met. 21 of 21 tests pass.
- Each edge-case decision is written in ARCHITECTURE.md §6 and has a test: met.
  - All-N/A dimension: "not scored", 0 points, weight not spread. Written in §6, in the §13 open question (now struck through) and in tickets/README.md. Test: scoring.test.ts "not scored", overall 90.
  - Rounding: full precision stored, one decimal place shown via `formatScore`. Tests cover 24.1875 shown as 24.2, and 79.96 shown as 80.0 but rated Established.
  - Critical item marked N/A: not a gap, listed in `criticalNotApplicable`, highlighted on the Result screen. A test covers it.
- Result screen still shows the same score working: met, by reading the code and the test. The mockup example computes 24.1875, which `formatScore` shows as 24.2, matching "24.2" in mockup/project/Result.dc.html. The dimension points 4.00, 8.00, 5.00, 3.75, 0.94 and 2.50 and the 5 gaps (CG1, CG3, CG6, CG7, CG8) are asserted in a test. I did not open the screen in a browser, because the instructions forbid running the dev server.

Ticket scope items 1 to 3 are met.
- vitest is installed and `npm test` is added.
- The rubric tests cover version, 6 dimensions, 28 items with unique ids, weights summing to 100, and the exact 8 critical items.
- The scoring tests cover the N/A-exclusion average, the points formula, the overall sum, rating bands at 39.99, 40, 59.99, 60, 79.99 and 80, critical gaps, the cap rule and the mockup example.

**What I checked**
- Ticket 03 scope and Done-when against the full diff (`git diff main...ticket/03-scoring-tests`) and the 4 commits.
- Security: no secrets, no server or DB imports added, no raw SQL. The changes are pure functions plus UI.
- Audit trail and data loss: no DB, migration or deletion changes.
- Officer-control rules: totals, ratings, gaps and cap are still computed in `scoring.ts` from final scores. The new `criticalNotApplicable` list does not trigger the cap, as decided.
- Scope: the only extras are `vitest.config.ts` and the tsconfig include for it, which the tests need.
- New library: only `vitest` was added, which the ticket requires.
- All other uses of `calculate` and `overall` in `src` (grep). Only finding 1 was inconsistent.
- The mockup source values for the 24.2 example, to confirm the test is not circular.
- Failure cases in the scoring code: undefined scores are treated as N/A (`?? null`), and an all-N/A dimension does not produce NaN.
- Unused edge cases: `.output/`, `.env` and `node_modules` are gitignored, so the build left nothing untracked.

> **Builder note on #1:** Fixed. `src/routes/plans.$planId.tsx` and `src/routes/index.tsx` (the same pattern on the plans list) now use `formatScore(result.overall)`.
>
> **Builder note on #2:** Done. The review is recorded in `tickets/reviews/03-review.md` (the folder CLAUDE.md names), and later rounds are added here.
