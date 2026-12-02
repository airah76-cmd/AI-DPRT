# 04 · Plan server functions + plan screens

**Build step:** 2 · **Depends on:** 01 · **Blocks:** 05, 11

## Goal
Plans are created, listed and opened from the database. Screens 1–3 stop using the browser store for plans.

## Scope
**Server** — `src/server/plans.ts` (`createServerFn`):
- `listPlans()` — each plan with its latest review status (verifying x of 28 / complete / none) and score or "Provisional"; plus the three counts on the Plans screen (plans, reviews awaiting verification, open actions)
- `createPlan(input)` — Zod-validated: PBT name, title, year (1980–2100), plan text with at least one `[p.N]` marker, missing documents
- `getPlan(planId)` — plan plus its reviews, newest first, with progress and result
- Install `zod`. Validation rules are shared with the New plan form.

**Screens**
| Screen | Mockup | Change |
|---|---|---|
| Plans list `/` | `Main.dc.html` | Load from `listPlans`; empty state "No plans yet" with a New plan button |
| New plan `/plans/new` | `NewPlan.dc.html` | Save through `createPlan`; disable the button while saving; show server errors next to fields |
| Plan detail `/plans/$planId` | `PlanDetail.dc.html` | Load from `getPlan`; "Plan not found" page for a bad id |

Keep the repeat-run check ("x of 28 AI scores differ between runs") working from database data.

## Done when
- [ ] Code review (Sonnet) is **CLEAN**, recorded in `reviews/04-review.md`
- [ ] A plan created on `/plans/new` is still there after a browser reload and on another device
- [ ] The seeded plan shows on `/`
- [ ] The browser never receives `DATABASE_URL` (check the network tab and built client files)
- [ ] Loading, empty and error states shown on all three screens
- [ ] Screens still match their mockups

## How to test
1. Open the app. The Seberang Perai plan should be in the list.
2. Click **New plan**, fill it in with a dummy plan, paste text with `[p.1]` and `[p.2]`, and save. You should land on its Plan detail page.
3. Reload the browser, then open the app on your phone. The new plan should still be there.
4. Try saving with the year left blank. You should see "Enter a year such as 2018."
5. Change the plan id in the address bar to nonsense. You should see "Plan not found".
