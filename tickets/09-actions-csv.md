# 09 · Action register + CSV export

**Build step:** 7 · **Depends on:** 05 · **Blocks:** 12

## Goal
The officer confirms, edits or discards each AI-drafted action, and can download the review and the actions as CSV.

## Scope
**Server** — `src/server/actions.ts`, `src/server/export.ts`
- `listActions(reviewId)` — sorted by `sort_order` (critical gaps first), with the CGs each action addresses and a flag when any addressed item now has a final score of 3+
- `updateAction(id, changes)` — owner, deadline, resources, indicator, status, description; confirming sets `confirmed = true`; every changed field logged
- `discardAction(id)` — logged
- `exportCsv(reviewId, 'review' | 'actions')`
  - `review.csv`: plan, review versions, model, each of the 28 items with AI score, final score, quote, location, notes, status; overall score and rating
  - `actions.csv`: all action fields plus confirmed / draft
  - UTF-8 with BOM so Excel shows Malay text correctly; disclaimer line at the top

**Screen** — Actions `/reviews/$reviewId/actions` (`Actions.dc.html`)
- Load from `listActions`; save through `updateAction` / `discardAction`
- Keep: "x of N confirmed", the side form, the "Items now scored 3+" warning, required-field errors
- Export buttons here and on Result download real files

## Done when
- [ ] Confirm, edit and discard survive a reload and are in `audit_log`
- [ ] Both CSVs open correctly in Excel, including Malay characters
- [ ] An action is flagged when the officer raises its items to 3+
- [ ] Screen still matches its mockup

## Decision needed
Language of the CSV export (ARCHITECTURE.md §13 q4).
