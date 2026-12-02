# 03 · Scoring tests + edge-case decisions

**Build step:** 3 · **Depends on:** — · **Blocks:** 06

## Goal
`src/rubric.ts` and `src/scoring.ts` are proven correct by tests, and the open edge cases are decided and coded.

## Scope
1. Install `vitest`; add `npm test`.
2. `src/rubric.test.ts`:
   - version is `v2.8`; 6 dimensions; 28 items; ids unique
   - weights 20 · 20 · 20 · 15 · 15 · 10, sum = 100
   - critical items exactly: 1.2 CG1 · 2.2 CG2 · 2.4 CG3 · 3.2 CG4 · 3.3 CG5 · 4.1 CG6 · 4.2 CG7 · 3.6 CG8
3. `src/scoring.test.ts` (BRIEF.md §7):
   - dimension average leaves N/A out
   - points = (average ÷ 4) × weight
   - overall = sum of six dimension points
   - rating bands at the edges: 39.99 / 40 / 59.99 / 60 / 79.99 / 80
   - critical gap = critical item with final score 0 or 1
   - cap rule: any critical gap caps the rating at **Developing**
   - the Result mockup's example scores give **24.2 · Initial · 5 critical gaps**
4. Decide and implement the three edge cases in ARCHITECTURE.md §6:
   - a dimension where every item is N/A
   - rounding (proposal: full precision stored, 1 decimal place shown)
   - a critical item marked N/A (proposal: not a gap, but highlighted)

## Done when
- [ ] Code review (Sonnet) is **CLEAN**, recorded in `reviews/03-review.md`
- [ ] `npm test` passes
- [ ] Each edge-case decision is written in ARCHITECTURE.md §6 and has a test
- [ ] The Result screen still shows the same score working

## How to test
1. Run `npm test`. Every test should show as passed (green).
2. Open the Result screen with the sample data. The overall score and rating should be the same as before this ticket.

## Decision needed
How to weight a dimension where every item is N/A.
