# 14 · Result screen redesign for the demo

**Build step:** — (demo polish) · **Depends on:** 08, 12 · **Blocks:** —

> Numbered 14 because `ticket/13-claude-review` (AI review with Claude) already uses 13.

## Goal
The Result screen tells the story of a review at a glance for the demo: score, rating, where the plan is weak, what to fix first and who decided each score. **Layout and styling only:** no change to scoring, rating or critical-gap logic in `src/scoring.ts`.

## Scope
1. **Header** (shared by every screen, in `__root.tsx`): dark navy `#0e2a47`, a teal `#2bb3a6` "DP" logo square, the name **AI-DPRT** and the subtitle **AI Disaster Planning Review Toolkit**. The disclaimer band stays underneath.
2. **Chips under the page title:** verified count (e.g. "28 of 28 verified by officer"), rubric version, prompt version (or "scored manually").
3. **Top row of three cards**
   - (a) **Overall score**: semicircle gauge filled to the score, the number in the middle, the rating pill below it, and the 4-step rating scale with the current rating highlighted.
   - (b) **Radar chart** of the 6 dimensions, each point = points as a percentage of that dimension's weight.
   - (c) **Critical gaps** "X of 8" with the cap-rule sentence, plus **Who decided the scores**: AI drafted / Officer accepted / Officer changed.
4. **Fix these first:** one card per critical gap: gap code and item id, item title, final score, the AI quote, section and page, and a link to that page of the plan text. With no quote: "No evidence found in the plan" and a link to the action register.
5. **Score by dimension:** one horizontal bar per dimension showing points out of weight, replacing the calculation table. A **Show full table** toggle opens the existing table.
6. **Documents referred to but not provided:** card with the count and the list (source labels kept).
7. Policy reference and Sense check cards stay, unchanged in behaviour.

**Rules:** teal for "officer" badges, blue for "AI" badges. Keyboard access, 4.5:1 text contrast, works at 375 px with no sideways scroll. Charts in plain SVG; no new library. Provisional results keep the banner, and the charts show "–" / pending items as today.

## Done when
- [ ] Code review (Sonnet) is **CLEAN**, recorded in `reviews/14-review.md`
- [ ] `src/scoring.ts` is unchanged (`git diff main -- src/scoring.ts` is empty)
- [ ] With the ticket 08 test scores, the screen still shows **24.2 / 100 · Initial · 5 of 8 critical gaps**
- [ ] Each critical gap has a card; its page link opens the plan text at that page
- [ ] "Show full table" opens the same table as before, by keyboard too
- [ ] Works at phone width (375 px) and keyboard only

## How to test
1. Open the result of the review you scored for ticket 08. Check the header, the chips and the three top cards. The gauge should be about a quarter full and say **24.2**, rating **Initial**.
2. Check the radar: each dimension's point should match its bar further down (e.g. half the weight = 50%).
3. Check **Who decided the scores**: the three numbers should match what you did on Verify (accepted as is vs. changed).
4. Under **Fix these first**, click a page link. The plan text should open at that page.
5. Click **Show full table**. The old calculation table appears. Click again to hide it.
6. Use only Tab / Enter / Space, then repeat on your phone. Nothing should need sideways scrolling.
7. Open a half-finished review. It should still say **Provisional**.
