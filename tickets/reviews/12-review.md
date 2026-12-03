# Ticket 12 review

## Round 1

**CLEAN**, round 1. This covers the code. Three of the ticket's Done-when items still need the plan owner (see Done when).

**Checks**
- typecheck: pass.
- test: pass (16 files, 157 tests).
- build: pass.

**Findings**

| # | Severity | File:line | Problem | Fix |
|---|---|---|---|---|
| 1 | minor | `src/server/review-number.ts` | `reviewNumber` selects every review id of the plan on each load of the verify, result and actions screens, then looks for the id in the list. That is fine at pilot size. | None needed now. |
| 2 | minor | `scripts/set-vercel-env.mjs` (untracked) | It is not in the branch diff. It prompts for the database string and Gemini key, and the key prompt is hidden. I found no secret values in the file. | Keep it out of the commit unless the plan owner wants it. If it is committed, re-check it for secrets. |

I found no security, audit-trail, officer-control or scope problems.

**Done when**
- Code review CLEAN recorded in `reviews/12-review.md`: not yet. This report needs to be saved there under `## Round 1`.
- No code imports the sample data or browser store: met. `sample.ts` and `store.ts` are deleted, and grep finds no `data/sample`, `data/store` or `SampleDataNote` left in `src`.
- Happy path on the deployed URL, keyboard only, desktop and phone: cannot tell. It needs a manual run by the plan owner.
- Each screen signed off against its mockup: cannot tell. It needs a manual comparison by the plan owner.
- README explains how to run locally and why each tool was chosen: met. The README diff adds this, and I did not read the new README text itself.

**What I checked**
- **Shared states:** I read `states.tsx` and the router defaults. Loading, error, not-found, empty, saving and live-status pieces are shared. The default not-found and error pages render inside the root shell, so the disclaimer shows on them too.
- **Server changes:** `review-number.ts` and the three store changes are read-only additions. They add no writes and no new input paths. They import only server-side modules, and `review-number.ts` has the `server-only` import.
- **Verify screen diff:**
  - Accept and save still go through the server functions.
  - There is no accept-all.
  - Totals are not computed in the UI.
  - `BusyButton` blocks double clicks and keeps keyboard focus.
  - Errors use `role="alert"`, and the note field shows its error through `Field`.
- **Accessibility:** skip link, heading focus after navigation, `role="status"` announcements, and card focus management after Accept, Edit and Cancel.
- **Export button:** errors are shown without leaking details.
- **Secrets:** no secrets in the diff.
- **Not run:** I did not run the dev server or view the deployed site. Mockup, phone-width and Vercel items were not verified.

---

> **Builder note on #1:** Accepted, as the reviewer says.
>
> **Builder note on #2:** Left untracked; it was there before this ticket.
