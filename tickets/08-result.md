# 08 · Result calculation + Result screen

**Build step:** 6 · **Depends on:** 05 · **Blocks:** 12

## Goal
The Result screen shows the score working, rating, cap rule, critical gaps, missing documents and policy reference from real final scores.

## Scope
**Server**
- `getResult(reviewId)` — runs `scoring.ts` on **final** scores only (never AI scores). Returns the full working, critical gaps, items that are critical but not gaps, missing documents (officer + AI, labelled by source), policy reference and location, and whether the review is complete.
- When all 28 items are verified, save `overall_score` and `rating` on the review. While items are pending, the result is **provisional** and nothing is saved.
- `confirmPolicy(reviewId)` and `correctPolicy(reviewId, value)` — both logged; on confirm, copy the reference to `plans.policy_reference`.

**Screen** — Result `/reviews/$reviewId/result` (`Result.dc.html`)
- Load from `getResult`
- Keep the provisional banner while items are pending
- Policy reference: Confirm / Correct it, with saving and error states
- "Export review CSV" button calls ticket 09's export

## Done when
- [ ] With the mockup's final scores, the screen shows **24.2 / 100 · Initial · 5 of 8 critical gaps**
- [ ] Changing a final score on Verify changes the result
- [ ] `overall_score` and `rating` are saved only once the review is complete
- [ ] Policy confirm/correct survives a reload and is in `audit_log`
- [ ] Screen still matches its mockup
