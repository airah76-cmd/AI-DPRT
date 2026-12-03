# 09 · Action register + CSV export

**Build step:** 7 · **Depends on:** 05, 07 · **Blocks:** 12

## Goal
The officer confirms, edits, adds or discards actions so the register matches the **final** scores, and can download the review and the actions as CSV.

## Scope
**Server** — `src/server/actions.ts`, `src/server/export.ts`
- `listActions(reviewId)` — actions that are not discarded, sorted by `sort_order` (critical gaps first), with:
  - the CGs each action addresses
  - a flag when any addressed item now has a final score of 3+ (ARCHITECTURE.md §4)
  - **uncovered items**: items with a final score of 0–2 that no action addresses (e.g. the AI scored 3 but the officer lowered it to 1)
- `addAction(reviewId, input)` — officer-written action; refused if the review already has 10 actions that are not discarded; logged
- `updateAction(id, changes)` — owner, deadline, resources, indicator, status, description; confirming sets `confirmed = true`; every changed field logged
- `discardAction(id)` — sets `discarded = true` (**never deletes the row**, BRIEF.md §9.4); logged; discarded actions are left out of the register and the CSV
- `exportCsv(reviewId, 'review' | 'actions')`
  - `review.csv`: plan, review kind and versions, model, each of the 28 items with AI score, final score, quote, location, notes, status; overall score and rating
  - `actions.csv`: all fields of actions that are not discarded, plus confirmed / draft
  - UTF-8 with BOM so Excel shows Malay text correctly; disclaimer line at the top

**Screen** — Actions `/reviews/$reviewId/actions` (`Actions.dc.html`)
- Load from `listActions`; save through `addAction` / `updateAction` / `discardAction`
- Keep: "x of N confirmed", the side form, the "Items now scored 3+" warning, required-field errors
- New: a notice "Items scored 0–2 with no action: 3.4, 5.1" with an **Add action** button (same side form, pre-filled with those items); button disabled at 10 actions
- Export buttons here and on Result download real files

## Done when
- [x] Code review (Sonnet) is **CLEAN**, recorded in `reviews/09-review.md`
- [x] Confirm, edit, add and discard survive a reload and are in `audit_log`
- [x] Discarded actions are still in the database with `discarded = true`
- [x] Every item with a final score of 0–2 is covered by an action, or listed as uncovered
- [x] An 11th action is refused
- [x] Both CSVs open correctly in Excel, including Malay characters
- [x] Screen still matches its mockup

## How to test
1. After an AI review, open the action register. Draft actions should be listed, critical gaps first.
2. Confirm one action with an owner and deadline. Reload. It should show **Confirmed**.
3. On Verify, raise an item covered by an action to 3. Back on the register, that action shows **Items now scored 3+**.
4. On Verify, lower an item the AI scored 3 down to 1. The register shows it under **Items scored 0–2 with no action**. Click **Add action**, fill it in and save.
5. Discard a draft. It disappears from the register; in the Neon console the row is still there marked discarded.
6. Click both export buttons and open the files in Excel. Malay text should read correctly.

## Decisions (plan owner, 3 Dec 2026)
- Built from `main`, not on top of ticket 07 (the plan owner had no preference). The walkthrough with real AI drafts waits for ticket 07.
- CSV headings, status words and disclaimer are in English; quotes, notes and actions stay as written.
- "Items scored 0–2 with no action" and "Items now scored 3+" use verified items only. The screen says how many items are still pending.
- A confirmed action can be discarded too, after an "are you sure" step.

Builder's defaults, for the plan owner to correct:
- An officer-written action starts as **Confirmed**: it must have every required field.
- An added action goes first if it covers a critical gap, otherwise last.
- A red CG label means a verified critical gap, as in the mockup. A grey one means that item is not verified yet.
- CSV text starting with `=`, `+`, `-` or `@` gets a leading apostrophe, so Excel never runs it as a formula.
