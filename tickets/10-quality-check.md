# 10 · Quality-check script

**Build step:** 8 · **Depends on:** 02, 07 · **Blocks:** —

## Goal
A repeatable check that the AI review meets the definition of done in BRIEF.md §4 and ARCHITECTURE.md §12.

## Scope
`scripts/quality-check.ts` (npm script `quality-check`) runs on the seed plan and prints:
1. **Quote accuracy** — samples 10 items with score ≥ 1; checks quote and page against the plan text. Target ≥ 9/10. Prints the 10 for the officer to confirm by hand.
2. **Stability** — runs the review twice; reports how many of 28 scores changed and which.
3. **Missing annexes** — confirms *Lampiran A–V* is in `ai_missing_documents`.
4. **Sense check** — overall score and rating vs the earlier manual result (28/100, Initial, rubric v2.6).

Calls Claude through the same code as the app (tickets 06 and 13). Runs against the Neon `dev` branch only. Writes a dated report to `scripts/reports/` (git-ignored).

## Done when
- [ ] Code review (Sonnet) is **CLEAN**, recorded in `reviews/10-review.md`
- [ ] Script runs end to end on the seed plan
- [ ] Results recorded in the README (step 8), including anything that missed its target

## How to test
1. Run `npm run quality-check`. It takes a few minutes (two Claude runs).
2. Read the printed report. Check each of the 10 sampled quotes against the PDF yourself and note how many are exactly right.
3. Confirm the report says Lampiran A–V were flagged as missing.
