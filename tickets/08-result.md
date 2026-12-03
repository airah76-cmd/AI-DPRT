# 08 · Result calculation + Result screen

**Build step:** 6 · **Depends on:** 05 · **Blocks:** 12

## Goal
The Result screen shows the score working, rating, cap rule, critical gaps, missing documents and policy reference from real final scores.

## Scope
**Server**
- `getResult(reviewId)` — runs `scoring.ts` on **final** scores only (never AI scores). Returns the full working, critical gaps, items that are critical but not gaps, missing documents (officer + AI, labelled by source), policy reference and location, and whether the review is complete.
- When all 28 items are verified, save `overall_score` and `rating` on the review. While items are pending, the result is **provisional** and nothing is saved.
- `confirmPolicy(reviewId)` and `correctPolicy(reviewId, value)` — both logged (`entity = review`); on confirm, copy the reference to `plans.policy_reference`.

**Screen** — Result `/reviews/$reviewId/result` (`Result.dc.html`)
- Load from `getResult`
- Keep the provisional banner while items are pending
- Policy reference: Confirm / Correct it, with saving and error states
- "Export review CSV" button calls ticket 09's export (hidden or disabled until 09 is done)

## Done when
- [x] Code review (Sonnet) is **CLEAN**, recorded in `reviews/08-review.md`
- [x] With the Result mockup's final scores, the screen shows **24.2 / 100 · Initial · 5 of 8 critical gaps**
- [x] Changing a final score on Verify changes the result
- [x] `overall_score` and `rating` are saved only once the review is complete
- [x] Policy confirm/correct survives a reload and is in `audit_log`
- [x] Screen still matches its mockup

## How to test
1. Using a manual review from ticket 05, enter the scores from the Result mockup (1.1 = 2, 1.2 = 1, 1.3 = 0 …).
2. Open the result. It should say **24.2 / 100, Initial, 5 of 8 critical gaps**.
3. Change item 4.2 from 0 to 3 on Verify, then reopen the result. The score and the gap count should change.
4. On a half-finished review, the result page should say **Provisional**.
5. For an AI review with a policy reference, click **Confirm**, reload, and check it still shows as confirmed.

## Decisions (plan owner, 3 Dec 2026)
- Built from `main`, not on top of ticket 07.
- Provisional result: pending items show as "–" and are left out. A dimension with nothing verified earns 0 for now.
- `overall_score` and `rating` are saved (and logged) when the Result screen opens, only if they changed. The screen always recalculates.
- A corrected policy reference counts as confirmed: it replaces the review's value, clears the old location and is copied to the plan. The old value stays in `audit_log` and `raw_ai_response`.
