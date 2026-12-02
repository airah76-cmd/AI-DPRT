# 05 · Audit log + score verification + Verify screen

**Build steps:** 3, 5 · **Depends on:** 01, 04 · **Blocks:** 07, 08, 09, 11

## Goal
The officer accepts or edits each of the 28 scores, every change is logged, and the Verify screen runs on real data.

## Scope
**Server**
- `src/server/audit.ts` — `logChange(tx, { entity, entityId, field, oldValue, newValue })`. Called inside the same transaction as every update. Entities: `criterion_score`, `action`, `plan`, `review`.
- `src/server/reviews.ts`
  - `getReview(reviewId)` — review, plan name/year, 28 scores, progress, missing documents (officer + AI), policy reference
- `src/server/scores.ts`
  - `acceptScore(reviewId, criterionId)` — final = AI score, status `accepted`
  - `editScore(reviewId, criterionId, finalScore | N/A, note)` — note required; N/A needs a reason; status `edited`; sets `final_is_na`
  - "Change" on a verified item re-opens it for editing (logged)
- No "accept all" anywhere.

**Screen** — Verify `/reviews/$reviewId/verify` (`Verify.dc.html`)
- Load from `getReview`; save through `acceptScore` / `editScore`
- Keep: dimension side nav with counts, All / Pending / Flagged filters, progress bar, critical and linked-agency pills, quote/page badges, "4 looks like" text, previous/next dimension links
- Show a saving state on the card and an error if a save fails (the card must not show "logged" unless the save worked)

## Done when
- [ ] Accepting and editing survive a reload
- [ ] Each change writes one `audit_log` row per changed field, with old and new values
- [ ] If the update fails, no audit row is written (same transaction)
- [ ] An edit without a note is refused by the server, not only the form
- [ ] Screen still matches its mockup
