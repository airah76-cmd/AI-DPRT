# Ticket 13 review

## Round 1

**CLEAN** (round 1). Typecheck, tests and build pass. The live-run Done-when items are "cannot tell", because I may not call the AI API.

**Checks**
- `npm run typecheck`: pass (no errors).
- `npm test`: pass. 15 files, 141 tests.
- `npm run build`: pass. The Anthropic SDK is bundled only in `.output/server`.

**Findings**

| # | Severity | File:line | Problem | Fix |
|---|---|---|---|---|
| 1 | minor | `src/ai/parse-review.ts:1` | The header comment still says "checks a Gemini reply". The other comments in the file were updated. | Change it to "an AI reply". |
| 2 | minor | `scripts/set-vercel-env.mjs` (untracked, not in the diff) | Its header says it prompts for the Gemini key and model, which are now `ANTHROPIC_API_KEY` and `CLAUDE_MODEL`. I did not see a secret in the part I read (the top 30 lines). Do not commit it before the prompts are updated. | Update the variable names, or leave it untracked or delete it (plan owner's call). |
| 3 | minor | `tickets/reviews/` | There is no `13-review.md` yet. This is normal at round 1. | Save this report there under `## Round 1`. |

**Done when**
- Code review CLEAN, recorded in `reviews/13-review.md`: met for the review itself. The file is not saved yet (finding 3).
- Live check, `npm run ai:check` on the seed plan: cannot tell. The script is wired to `reviewPlanWithClaude`, but I did not run it.
- One review, 28 pending scores, at most 10 draft actions, with model and versions: cannot tell live. `saveAiReviewIn` does this in one transaction: the review with `modelName` taken from the reply's actual model, `promptVersion` and `rubricVersion`, 28 score rows, the draft actions, and an `audit_log` row. A bad parse throws before anything is saved.
- Two runs show the repeat-run check: cannot tell live. Every run saves a new review, and `repeatRunDiff` is still read in `getPlan`.
- A wrong key shows a plain error and saves nothing: met in code. A 401 or 403 gives "The AI service refused the API key…". `plainError` removes the key from error text. `runAiReview` returns `{ok:false,error}`, which the screen shows in `role="alert"`, and nothing is written. The tests also cover refusal, cut-off and empty replies.
- Action register works on real drafts: cannot tell live. `draftActionRows` produces rows with `sortOrder`, critical gaps first, and unconfirmed. Their owner defaults to "to be confirmed by PBT" and their deadline is null unless the date is real.
- Plan detail matches the mockup apart from the AI's name and time: cannot tell. The changes are limited to the model and prompt values, the run status block and the error display. I did not compare against the mockup.

**What I checked**
- **Secrets:** `ANTHROPIC_API_KEY` is read only in `src/ai/claude.ts`, which imports `server-only`. `.env.example` has placeholders only. No `.env` file is tracked, and no `sk-ant` string appears in `src` or `scripts`.
- **Server boundaries:** the routes and components import no `src/ai` or `src/db` modules. `runAiReview` validates its input with Zod, plus a UUID check and a "plan gone" path.
- **Errors shown to the user:** they are plain messages. The server logs only the first line, cut to 300 characters.
- **Audit and data safety:**
  - The AI review save writes the review, scores, actions and `audit_log` row in one transaction.
  - No deletes were added. There are no schema or migration changes.
  - The database connection is not held open while Claude works.
- **Officer in control:**
  - Scores are saved as pending, with AI values in `ai_*` columns only.
  - Critical-gap ordering of actions uses `calculate()` from `scoring.ts`, for display order only.
  - No totals are taken from the AI.
  - I did not touch verification code.
- **Timeouts and retries:** one `AbortSignal` of 270 s covers both tries, and Vercel `maxDuration` is 300 s. A double click is guarded with a ref. A lost connection prompts the officer to check the review list.
- **Claude replies:** refusal, `max_tokens` and empty replies each give a plain error and save nothing. The saved model is the one named in the reply, so a fallback model is recorded correctly. The reply is parsed by the unchanged `parse-review` rules, with one retry.
- **Scope:**
  - The new library `@anthropic-ai/sdk` is the one the ticket names, and `@google/genai` stays installed as decided.
  - `gemini.ts` and its test were removed, as the ticket intends.
  - The `store.ts` removal of `createSampleAiReview` is dead-code cleanup that follows from the real runner.
  - The `ai-flags.ts` extraction adds tests, and now flags a quote that is not in the plan, which goes slightly beyond the ticket text but is sensible.
  - Remaining "Gemini" mentions are in `src/data/sample.ts` and `src/components/ui.tsx`, plus the `parse-review.ts` comment (finding 1). The first is deferred to ticket 12 by the ticket; I did not check `ui.tsx`.

> **Builder note on #1:** Fixed (comment only).

> **Builder note on #2:** Not part of this ticket; left untracked. It still asks for the Gemini key, so it must be updated before it is used again.

> **Builder note on #3:** This file.
