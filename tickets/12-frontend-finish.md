# 12 · Frontend finish

**Build step:** 8 · **Depends on:** 04, 05, 07, 08, 09, 11 · **Blocks:** —

## Goal
The app is ready for the pilot: no sample data left, consistent states on every screen, and a final check against all six mockups.

## Scope
1. **Remove sample data** — delete `src/data/sample.ts`, the browser store in `src/data/store.ts`, and the "sample data" notes (`SampleDataNote`). Keep shared types.
2. **Consistent states** — one shared pattern (in `src/components/`) for loading, empty, saving and error states, used by all six screens. Friendly "not found" page for bad plan/review ids.
3. **Mockup check** — compare each screen with its mockup in `mockup/project/` at desktop width and at phone width (375 px). Fix differences in layout, wording and states. No horizontal page scroll on phones.
4. **Accessibility pass** — keyboard-only run through the whole happy path; visible focus; labels on all fields; status messages announced (`role="status"`); colour is never the only signal (scores, badges).
5. **Disclaimer** — "Draft for officer verification. Not an official assessment." on every page, including error and not-found pages.
6. **Deployment** — confirm Vercel env vars are set for production, run the happy path on the deployed URL; apply the Deployment Protection decision.

## Done when
- [ ] `grep` finds no imports of the sample data or browser store
- [ ] Happy path (BRIEF.md §2) works on the deployed URL, keyboard only, at desktop and phone width
- [ ] Each screen signed off against its mockup
- [ ] README "Current status" updated

## Decision needed
Turn on Vercel Deployment Protection for the pilot URL (ARCHITECTURE.md §13 q3)?
