# 07 · Run AI review end to end

**Build step:** 4 · **Depends on:** 05, 06 · **Blocks:** 10, 12

## Goal
"Run AI review" on Plan detail calls Gemini for real, saves the draft, and opens the Verify screen.

## Scope
**Server** — `runAiReview(planId)` in `src/server/reviews.ts`:
1. Load the plan; build the prompt; call Gemini (ticket 06).
2. In one transaction insert:
   - `reviews` row with `rubric_version`, `prompt_version`, `model_name`, `documents_reviewed`, `ai_missing_documents`, `ai_policy_reference`, `raw_ai_response`
   - 28 `criterion_scores` rows, status `pending`, with quote-check results
   - up to 10 `actions` rows, `confirmed = false`, critical gaps first (`sort_order`)
3. Set the Vercel function `maxDuration` (e.g. 60 s).
4. On failure nothing is saved and the officer sees the error.

**Screen** — Plan detail (`PlanDetail.dc.html`)
- Replace the simulated progress bar with a real running state: "Gemini is reading N pages… about 30–60 s"
- Disable the button while running; prevent double-submits
- Show the error message under the button if Gemini fails twice
- Show the real model name (from `GEMINI_MODEL`) instead of "Sample for now"
- On success, go to the Verify screen
- Remove `createSampleAiReview` from use

## Done when
- [ ] Running on the seed plan creates 1 review, 28 pending scores and ≤ 10 draft actions
- [ ] The review records the model name, rubric version and prompt version
- [ ] Two runs on the same plan show the repeat-run check on Plan detail
- [ ] A forced failure (bad API key) shows an error and saves nothing
- [ ] Screen still matches its mockup
