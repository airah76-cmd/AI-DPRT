# 11 · Plan detail: missing features

**Build step:** 3 · **Depends on:** 04, 05 · **Blocks:** 12

## Goal
Build the two things on the Plan detail mockup (`PlanDetail.dc.html`) that the current screen does not have. (**Score manually** moved to ticket 05.)

## Scope
1. **Edit plan details**
   - Button in the page header opens an edit form (same fields and validation as New plan)
   - `updatePlan(planId, changes)` server function; every changed field logged (`entity = plan`)
   - Warn if the plan already has reviews: changing the text does not change existing reviews
2. **View full text**
   - Link under the plan-text preview opens the whole text (full-height panel or its own page), with page markers visible

## Decisions (plan owner, 3 Dec 2026)
- Built from `main`, before ticket 07 is merged.
- Edit and full text are their own pages: `/plans/<id>/edit` and `/plans/<id>/text`.
- `audit_log` keeps the full old and new plan text: existing reviews quote the old text and there is no other copy.
- Existing reviews keep their scores, quotes and notes, but their screens read the plan name, title, year and missing documents live. The warning says so.

## Done when
- [ ] Code review (Sonnet) is **CLEAN**, recorded in `reviews/11-review.md`
- [ ] Plan edits survive a reload and are in `audit_log`
- [ ] Full text readable for the 17-page seed plan
- [ ] Screen still matches its mockup

## How to test
1. Open a plan and click **Edit plan details**. Change the year and save. Reload; the new year should show.
2. In the Neon console, `audit_log` should have a row for the year change.
3. On a plan with reviews, open the edit form. A warning should say existing reviews will not change.
4. Click **View full text**. All 17 pages should be readable, from `[p.1]` to `[p.17]`.
