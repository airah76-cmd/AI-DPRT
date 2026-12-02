# 05 · Audit log + manual review + Verify screen

**Build steps:** 3, 5 · **Depends on:** 01, 04 · **Blocks:** 07, 08, 09, 11

## Goal
The officer can start a manual review, accept or edit each of the 28 scores, every change is logged, and the Verify screen runs on real data. This gives a working review **before** Gemini is connected (BRIEF.md step 3: "works without AI").

## Scope
**Server**
- `src/server/audit.ts` — `logChange(tx, { entity, entityId, field, oldValue, newValue })`. Called inside the same transaction as every update. Entities: `plan`, `review`, `criterion_score`, `action`.
- `src/server/reviews.ts`
  - `createManualReview(planId)` — review with `kind = manual`, 28 `pending` scores with no AI score, quote or note, and no draft actions
  - `getReview(reviewId)` — review, plan name/year, 28 scores, progress, missing documents (officer + AI), policy reference
- `src/server/scores.ts`
  - `acceptScore(reviewId, criterionId)` — AI reviews only; final = AI score, status `accepted`
  - `editScore(reviewId, criterionId, finalScore | N/A, note)` — note required; N/A needs a reason; status `edited`; sets `final_is_na`
  - "Change" on a verified item re-opens it for editing (logged)
- No "accept all" anywhere.

**Screens**
- Plan detail: enable **Score manually**; on click, create the review and open Verify. Reviews table shows "#N · Manual".
- Verify `/reviews/$reviewId/verify` (`Verify.dc.html`)
  - Load from `getReview`; save through `acceptScore` / `editScore`
  - Keep: dimension side nav with counts, All / Pending / Flagged filters, progress bar, critical and linked-agency pills, quote/page badges, "4 looks like" text, previous/next dimension links
  - **Flagged** shows any item with a page mismatch or an entry in `ai_flags` (ticket 06), and the card lists the reasons
  - **Manual mode:** no AI score, quote, badge or Accept button; the officer enters score + note for each item
  - Saving state on the card; an error if a save fails (the card must not show "logged" unless the save worked)

## Done when
- [ ] Code review (Sonnet) is **CLEAN**, recorded in `reviews/05-review.md`
- [ ] A manual review can be created and all 28 items scored
- [ ] Accepting and editing survive a reload
- [ ] Each change writes one `audit_log` row per changed field, with old and new values
- [ ] If the update fails, no audit row is written (same transaction)
- [ ] An edit without a note is refused by the server, not only the form
- [ ] Screen still matches its mockup

## How to test
1. Open the Seberang Perai plan and click **Score manually**. The Verify screen opens with 0 of 28 verified.
2. Give item 1.1 a score of 2 with a note. Reload the page. The score and note should still be there.
3. Try to save item 1.2 with no note. You should see an error and nothing saved.
4. In the Neon console, open `audit_log`. There should be rows for item 1.1 showing the old and new values.
5. Score all 28 items. The progress bar reaches 28 of 28 and the Plan detail table shows the review as Complete.

## Carried from the ticket 04 review
- `createPlan` (`src/server/plans.ts`) writes no audit row yet. Once `logChange()` exists, save the plan and a `plan` / `created` audit row in one transaction.
- `progressOf` (`src/lib/review-summary.ts`) treats a review as complete when every existing row is verified. Require all 28 rubric items, and create all 28 score rows in one transaction.
