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

## Round 2

**CLEAN**, round 2. This is clean as code, but the ticket cannot be closed yet. The live Gemini check and the live-run Done-when items still need the plan owner's key.

**Checks**
- `npm run typecheck`: pass
- `npm test`: pass (11 files, 108 tests)
- `npm run build`: pass

**What changed since round 1:** one commit, a109e39, touching only `src/ai/gemini.ts` and `src/ai/gemini.test.ts`. The other new commit, a6eff9d, is a merge of main (ticket 08). I did not re-review that merge's content beyond the passing checks.

**Findings**

| # | Severity | File:line | Problem | Fix |
|---|---|---|---|---|
| none | | | No blocking or should-fix findings. | |

I checked the new commit:
- **Key refusal:** `isKeyRefused` (`src/ai/gemini.ts`, around line 144) treats HTTP 401, 403, and 400 with `API_KEY_INVALID` as a refused key. The officer sees a fixed sentence: "The AI service refused the API key. Ask the person who set up the app to check it, or score the plan manually." It contains no key, JSON or stack. Nothing is saved, because the error is thrown before any database write.
- **Other API errors:** `plainMessage` pulls only Google's own `error.message` sentence out of the JSON. If the message is not JSON it falls back to the raw text. It is still cut to the first line and 300 characters, and `redactError` has already stripped the key.
- **Tests:** the new tests cover 400, 401 and 403 for the refused-key case, and 404 for the plain-sentence case. They also assert no `{` appears in the message.

**Done when** (the ticket's checkboxes are still unticked, which is correct)
- Live Gemini check passes on the seed plan: cannot tell. It needs `GEMINI_API_KEY` ("build first, key later"). It must pass before merge.
- Code review CLEAN recorded in `reviews/07-review.md`: met in code for this round. The builder still has to record round 2 in the file.
- 1 review, 28 pending scores, at most 10 draft actions: met in code (unchanged since round 1). Needs a live run to show.
- Model name, rubric version, prompt version recorded: met in code (unchanged since round 1).
- Repeat-run check after two runs: cannot tell. It needs two live runs.
- Forced failure (bad key) shows an error and saves nothing: met in code. The new message now reads plainly for a bad key. Confirm it on screen with a live bad-key run.
- Deployment Protection: ticked.
- Screen matches its mockup: cannot tell, because I did not run the dev server.

**What I checked**
- Read the ticket, the round 1 record, the full branch stat and the a109e39 diff.
- Both round 1 findings were minor and already noted by the builder, so nothing carries over.
- Confirmed that the new error path adds no new import and no new library.
- Confirmed that key redaction still applies before any message is built.
- Confirmed that the untracked `scripts/set-vercel-env.mjs` is not in the branch diff.
- I did not call Gemini, touch a database or run the dev server.

## Round 3

**CLEAN**, round 3. This is clean as code, but the ticket cannot be closed yet. The live Gemini check and the live-run Done-when items still need the plan owner's key.

**Checks**
- `npm run typecheck`: pass
- `npm test`: pass (15 files, 137 tests)
- `npm run build`: pass

**What changed since round 2:** only the merge commit 85b7642 (main with tickets 09 and 11 merged into ticket 07) and the round 2 review record. No ticket 07 code was touched. I read the merge's diff on the files where 07 and the new tickets overlap: `src/routes/plans.$planId.tsx`, `src/server/plans.ts` and `src/server/reviews.ts`.

**Findings**

| # | Severity | File:line | Problem | Fix |
|---|---|---|---|---|
| none | | | No blocking or should-fix findings. | |

- **Merge of Plan detail (`src/routes/plans.$planId.tsx`):** the merge keeps the real `runAiReview` flow from ticket 07. It adds only ticket 11's Edit and View full text links and moves `PlanError` and `PlanNotFound` into `plan-pages`.
- **`createSampleAiReview`:** a grep over `src` finds no remaining uses.
- **`src/server/plans.ts`:** it gains only ticket 11's `updatePlan`. Ticket 11's own review covered it.
- **Scope:** the merge adds nothing for ticket 07 beyond what ticket 07 already had.

**Done when** (the ticket's checkboxes are still unticked, which is correct)
- Live Gemini check passes on the seed plan: cannot tell. It needs `GEMINI_API_KEY`, and it must pass before merge.
- Code review CLEAN recorded in `reviews/07-review.md`: met for this round. The builder still has to record round 3 in the file.
- 1 review, 28 pending scores and at most 10 draft actions: met in code, unchanged. Needs a live run to show.
- Model name, rubric version and prompt version recorded: met in code, unchanged.
- Repeat-run check after two runs: cannot tell. It needs two live runs.
- Forced failure (bad key) shows an error and saves nothing: met in code. It still needs a live run to confirm on screen.
- Deployment Protection: ticked.
- Screen matches its mockup: cannot tell, because I did not run the dev server.

**What I checked**
- Read the ticket and the round 1 and 2 records. No earlier finding is still open. Both round 1 findings were minor and the builder noted them.
- Read the branch log and the diff since the round 2 commit.
- Read the merge diff on the overlapping files.
- Ran the three checks.
- I did not call Gemini, touch a database or run the dev server.

## Round 4

**CLEAN**, round 4. The code is clean, but the ticket still can't be closed. The live-run Done-when items need a real Gemini key (see Done when).

**Checks**
- `npm run typecheck`: pass
- `npm test`: pass (15 files, 137 tests)
- `npm run build`: pass

**What changed since round 3:** one commit, bac7c5f, touching only `src/prompts/review-schema.ts` and `src/ai/gemini.test.ts`. It removes `minItems` and `maxItems` (28) from the `criteria` list in the schema sent to Gemini. The reason given is that the live check found Gemini refuses that length as too complex. The id `enum` stays.

**Findings**

| # | Severity | File:line | Problem | Fix |
|---|---|---|---|---|
| none | | | No blocking or should-fix findings. | |

The schema no longer forces 28 items, so I checked that nothing else relies on it. `src/ai/parse-review.ts:42-55` still checks the id list after the reply arrives. It reports missing, unknown and repeated ids, and rejects the whole reply if the list is wrong. That means a short or padded reply is still refused and nothing is saved. The updated test asserts that the length keys are absent, the id enum is intact and the 10-action cap remains.

**Done when**
- Live Gemini check passes on the seed plan: cannot tell. The commit says it came from a live run, but I can't see the 28-item and 10-action result. The plan owner should confirm that run now passes after this fix. Two quotes still need checking against `seed/seberang-perai.txt`.
- Code review CLEAN recorded in `reviews/07-review.md`: this round is CLEAN. The builder still has to record rounds 3 and 4 in the file.
- 1 review, 28 pending scores and at most 10 draft actions: met in code, unchanged. Needs a live run to show.
- Model name, rubric version and prompt version recorded: met in code, unchanged.
- Repeat-run check after two runs: cannot tell. It needs two live runs.
- Forced failure (bad key) shows an error and saves nothing: met in code, unchanged. It still needs a live run to confirm on screen.
- Deployment Protection: ticked.
- Screen matches its mockup: cannot tell. I did not run the dev server.

**What I checked**
- Read the ticket and the round 1-3 records. No earlier finding is open.
- Read the full diff since round 3 and the parse-review id validation.
- Ran the three checks.
- Confirmed no other source files changed.
- The untracked `scripts/set-vercel-env.mjs` is not in the branch diff.
- I did not call Gemini, touch a database or run the dev server.
