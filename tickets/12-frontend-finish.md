# 12 · Frontend finish

**Build step:** 8 · **Depends on:** 04, 05, 07, 08, 09, 11 · **Blocks:** —

## Goal
The app is ready for the pilot: no sample data left, consistent states on every screen, a final check against all six mockups, and an up-to-date README.

## Scope
1. **Remove sample data** — with the plan owner's go-ahead (BRIEF.md §9.4), delete `src/data/sample.ts`, the browser store in `src/data/store.ts`, and the "sample data" notes (`SampleDataNote`). Keep shared types.
2. **Consistent states** — one shared pattern (in `src/components/`) for loading, empty, saving and error states, used by all six screens. Friendly "not found" page for bad plan/review ids.
3. **Mockup check** — compare each screen with its mockup in `mockup/project/` at desktop width and at phone width (375 px). Fix differences in layout, wording and states. No horizontal page scroll on phones.
4. **Accessibility pass** — keyboard-only run through the whole happy path; visible focus; labels on all fields; status messages announced (`role="status"`); colour is never the only signal (scores, badges).
5. **Disclaimer** — "Draft for officer verification. Not an official assessment." on every page, including error and not-found pages.
6. **README** (BRIEF.md §4) — update "Current status"; add the new tools to "Why each tool": Drizzle ORM, Neon serverless driver, Zod, Vitest, pdfjs-dist, tsx; add the database and seed commands to "Run it locally".
7. **Deployment** — confirm Vercel env vars are set for Preview and Production; run the happy path on the deployed URL; check Deployment Protection is on as decided in ticket 07.

## Done when
- [ ] Code review (Sonnet) is **CLEAN**, recorded in `reviews/12-review.md`
- [x] No code imports the sample data or browser store
- [ ] Happy path (BRIEF.md §2) works on the deployed URL, keyboard only, at desktop and phone width
- [ ] Each screen signed off against its mockup
- [x] README explains how to run locally and why each tool was chosen

## How to test
1. Open the live Vercel URL. Run the whole happy path on the Seberang Perai plan: create → run AI review → verify all 28 → result → confirm actions → export both CSVs.
2. Do it again using only the keyboard (Tab, Enter, Space).
3. Do it on your phone. Nothing should need sideways scrolling.
4. Open each screen next to its mockup and note any differences.
5. Open a bad address (e.g. `/plans/abc`). You should see a friendly page with the disclaimer.
