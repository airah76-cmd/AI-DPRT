# Review — ticket 07

## Round 1

**CLEAN**, round 1. This is clean as code, but the ticket cannot be closed yet. Two Done-when items still need the plan owner's key and live runs (listed below).

**Checks**
- `npm run typecheck`: pass
- `npm test`: pass (10 files, 98 tests)
- `npm run build`: pass
- I did not run `npm run db:check-ai-review`, because it writes to the Neon dev database (rolled back) and I was told not to touch a database.

**Findings**

| # | Severity | File:line | Problem | Fix |
|---|---|---|---|---|
| 1 | minor | `C:\Users\nooraidah.abdullah\Documents\ai-dprt\vite.config.ts:9` | `nitro({ vercel: { functions: { maxDuration: 300 } } })` typechecks and matches the nitro type (`VercelServerlessFunctionConfig.maxDuration`). The local build is not a Vercel build, so I could not see `maxDuration: 300` in `.vc-config.json`. | After the first Vercel deploy, confirm the function shows a 300 s limit. Vercel plan limits can cap this. |
| 2 | minor | `C:\Users\nooraidah.abdullah\Documents\ai-dprt\src\server\reviews.ts:35-37` | Nothing on the server stops two simultaneous runs on one plan, for example from two tabs. The button guard is client-side only. The ticket's decision "every run creates a new review" makes this acceptable. | None needed. Optionally note it. |

No blocking or should-fix findings.

**Done when**
- Live Gemini check: not met, cannot tell. It needs `GEMINI_API_KEY` in `.env`, and the plan owner chose "build first, key later". It must pass before merge.
- Code review CLEAN recorded in `reviews/07-review.md`: this round is CLEAN. The builder still has to record it.
- One review, 28 pending scores and at most 10 draft actions: met in code. `saveAiReviewIn` in `src/server/review-store.ts` does it in one transaction, with `confirmed` left at its default and critical gaps first. `scripts/ai-review-check.ts` covers it, but I did not run it. A live run is still needed.
- Model name, rubric version and prompt version recorded: met. They are set in `saveAiReviewIn`. `model` comes from the Gemini result, and Plan detail shows `GEMINI_MODEL`.
- Repeat-run check on Plan detail: cannot tell. Every run is a new review, and `repeatRunDiff` already existed in `plans.ts`. It needs two live runs.
- Forced failure (bad key) shows an error and saves nothing: met in code. The save only happens after a successful Gemini result, and Gemini errors are redacted to a message. `runAiReview` returns `{ ok: false, error }`, and the screen shows it in a `role="alert"` paragraph. The check script also shows a failed insert leaves nothing behind. It still needs a live run.
- Deployment Protection: already ticked.
- Screen matches its mockup: cannot tell. I did not run the dev server. The running state, disabled buttons, error line and model name are in place, and the new CSS looks consistent.

**What I checked**
- Security:
  - `src/ai/*` and `src/db/*` are reached only through server functions and `server-only` modules.
  - `runAiReview` validates input with Zod and a UUID test.
  - Errors are sanitized: a `GeminiReviewError` message, or a generic message with one truncated log line.
  - `redactError` is still applied to Gemini errors, and the timeout path gives a plain message.
  - No secrets in the diff.
  - `lib/ai-flags.ts` has no server imports, so it is safe in the browser.
- Audit trail:
  - The review, scores, actions and `audit_log` row are written in one `db.transaction`.
  - No deletes.
  - No migration was added.
- Officer control:
  - Scores are inserted as `pending` with `final*` columns untouched.
  - Actions are inserted unconfirmed.
  - Critical-gap ordering uses `calculate()` in `scoring.ts`, as the ticket's decision allows.
  - Nothing is auto-accepted, and there is no accept-all.
- Ticket decisions:
  - `realDate` validates calendar dates.
  - Unknown item ids are dropped and de-duplicated.
  - A quote not found in the plan text is flagged, and the "no quote" case is not flagged.
  - The per-call limit is 130 s.
  - `createSampleAiReview` is removed from the store, and a grep finds no remaining uses.
- Failure handling:
  - Missing plan and bad id.
  - A lost connection on the client.
  - Double-click guard (ref plus disabled button).
  - Navigating away mid-run.
- Scope: `package.json` gains only an npm script, and there are no new libraries. The untracked `scripts/set-vercel-env.mjs` is not in the branch diff.
- Tests: new tests cover `draft-rows` and `ai-flags`.

> **Builder note on #1:** A local build with `NITRO_PRESET=vercel` wrote `"maxDuration": 300` to `.vc-config.json`. Still to confirm on a real Vercel deployment.

> **Builder note on #2:** Accepted. Every run is a new review by decision, and two runs do not overwrite each other.
