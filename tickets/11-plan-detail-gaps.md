# 11 · Plan detail: missing features

**Build step:** 3 · **Depends on:** 04, 05 · **Blocks:** 12

## Goal
Build the three things on the Plan detail mockup (`PlanDetail.dc.html`) that the current screen does not have.

## Scope
1. **Edit plan details**
   - Button in the page header opens an edit form (same fields and validation as New plan)
   - `updatePlan(planId, changes)` server function; every changed field logged (`entity = plan`)
   - Warn if the plan already has reviews: changing the text does not change existing reviews
2. **View full text**
   - Link under the plan-text preview opens the whole text (full-height panel or its own page), with page markers visible
3. **Score manually** (build step 3: "works without AI")
   - Enable the button; `createManualReview(planId)` creates a review with `kind = manual`, 28 `pending` scores with no AI score/quote, and no draft actions
   - The Verify screen in manual mode: no AI score, quote or badge; officer enters score + note for each item
   - Reviews table shows "#N · Manual"

## Done when
- [ ] Plan edits survive a reload and are in `audit_log`
- [ ] Full text readable for the 17-page seed plan
- [ ] A manual review can be completed and reaches the Result screen without any Gemini call
- [ ] Screen still matches its mockup
