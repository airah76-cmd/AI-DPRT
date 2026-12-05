# Ticket 14 · Review

## Round 1

**CLEAN** (round 1)

**Checks**
- `npm run typecheck`: pass.
- `npm test`: pass, 16 files and 167 tests.
- `npm run build`: pass.
- `git diff main -- src/scoring.ts`: empty, so `src/scoring.ts` is unchanged.

**Findings**

| # | Severity | File:line | Problem | Fix |
|---|---|---|---|---|
| 1 | minor | `C:\Users\nooraidah.abdullah\Documents\ai-dprt\src\routes\reviews.$reviewId.result.tsx:394` | The link goes to `#page-N`, where N is the page number the AI cited. If the plan text has no `[p.N]` marker, the link opens the text at the top and gives no sign of why. | Optional. Link only when the page exists in `sectionIds`, or leave as is. |
| 2 | minor | `C:\Users\nooraidah.abdullah\Documents\ai-dprt\tickets\reviews\14-review.md` | The review file does not exist yet. | The builder saves this report there under `## Round 1`. |

No blocking or should-fix findings.

**Done when**
- **Code review CLEAN, recorded in `reviews/14-review.md`:** cannot tell yet. This round is CLEAN, but the file is not saved.
- **`src/scoring.ts` unchanged:** met. The diff is empty.
- **24.2 / 100 · Initial · 5 of 8 critical gaps:** cannot tell, because I did not run the app. The code reads these values from `resultView` and `scoring.ts` and does not recompute them. The radar and bars use `weightShare`, which is points divided by weight.
- **Each critical gap has a card with a working page link:** met in code. `r.criticalGaps` maps to one `FixCard` each. Each card shows the code, item id, title, final score, quote, section and page. `sectionIds` gives `#page-N` anchors that the plan text page renders and tests cover. A card with no quote shows "No evidence found in the plan" and a link to the action register.
- **"Show full table" opens the same table, by keyboard too:** met. It is a real `<button>` with `aria-expanded` and `aria-controls`, and the table is the same `DataTable`, toggled with `hidden`.
- **Works at 375 px and keyboard only:** met in CSS and markup. The grids use `minmax(min(100%, …))`, the table keeps its wrapper, and the pill and header colours are chosen for contrast. Navy text on the teal logo is deliberate because white on that teal fails 4.5:1. I did not test on a real device.

**What I checked**
- **Server and security:** the `result-store.ts` changes only read extra columns, with no new writes, so no audit gap. `evidence` and `decided` are plain data derived from final scores and statuses. They are not secrets, and `src/db` is still imported only on the server side.
- **Unit tests:** the new ones cover `locationParts`, `evidenceOf`, `whoDecided` and `sectionIds`.
- **Provisional state:** the banner stays, the gauge shows "–" when nothing is verified, and the "(provisional)" labels stay.
- **Rules:** no new library, and the charts are plain SVG. Teal is used for officer badges and blue for AI badges. The radar is hidden from screen readers and a text list carries the same numbers. No "accept all" and nothing is auto-accepted.

### Builder notes
- **Finding 1 (left as is):** this only happens when the AI cites a page the plan text does not have. In that case the quote check has already failed, and the card shows the check note in amber (e.g. "Quote not found in plan text") right above the link, so the officer can see why. Checked in the browser: on the dummy plan, which has only page 1, the "page 2" link opens the text at the top with that note on the card. A real cited page (page 7 of a 10-page plan) scrolls straight to that page.
- **Finding 2:** done (this file).
- Builder browser check of the 24.2 figure: the ticket 08 review was not among the dev data opened. The scoring code is unchanged and its tests (`result-view.test.ts`, mockup scores → 24.1875, Initial, 5 gaps) still pass.
