# Ticket 06 · Code review

## Round 1

**CLEAN** (round 1)

**Checks**
- `npm run typecheck`: pass.
- `npm test`: pass (8 files, 87 tests).
- `npm run build`: pass.

**Findings:** no blocking or should-fix findings.

| # | Severity | File:line | Problem | Fix |
|---|---|---|---|---|
| 1 | minor | `src/prompts/review-v1.md` (STEP 7) | The step numbers jump from 5 to 7 because Gem v2.8's STEP 6 was removed. A reader could think a step is missing. | Renumber to STEP 6, or add a one-line comment saying the Gem's STEP 6 was dropped on purpose. |
| 2 | minor | `src/ai/gemini.ts` `describe()` | A raw SDK error message, cut to 300 characters, is shown to the user. The comment says the SDK never puts the API key in messages, but nothing checks that. | Optional: run a redaction on the text for `GEMINI_API_KEY` before it is returned. |

> **Builder note on #1:** Kept as is. The jump from STEP 5 to STEP 7 is already in the Gem v2.8 source (BRIEF.md Appendix A, which has no STEP 6). `review-v1.md` copies the Gem word for word apart from the two changes in BRIEF.md §8. A comment in the .md file would be sent to Gemini as part of the prompt, so the reason is recorded here instead.

> **Builder note on #2:** Fixed. `describe()` now replaces the API key with `[redacted]` if it ever appears in an error message, and a test covers it.

**Done when**
- Code review CLEAN, recorded in `reviews/06-review.md`: pending. The builder must save this report there.
- Nothing under `src/ai/` or `src/prompts/` reachable from browser code: met. Every file in both folders, including `review-schema.ts`, imports `@tanstack/react-start/server-only`. The build passes, and no route or UI file imports these folders yet.
- Parser tests cover valid reply, missing id, extra id, long quote, score ≥ 1 with no quote, and invalid JSON: met. The tests also cover a repeated id, a score out of range, more than 10 actions, and exactly 25 versus 26 words.
- Quote-check tests cover found, page mismatch and not found: met. Extra cases include a quote with "...", a quote over a page break, and no page cited.
- Manual run on the seed plan returns a valid draft: cannot tell. `npm run ai:check` exists and imports under tsx. I did not call Gemini, as my rules forbid it. The builder or plan owner must run it and show the output. I confirmed the seed text has `[p.N]` markers that `splitPages` reads.

**What I checked**
- **Security:** no secret is committed. `.env` is not tracked, and `.env.example` has placeholder `GEMINI_API_KEY` and `GEMINI_MODEL` lines. The key and model come from the environment only. The model is never hard-coded. Server-only guards are in place.
- **Database and officer control:** no database access in the diff, so no audit, delete or migration issues. Totals, ratings and gap flags are not in the schema. The prompt tells the AI not to report them. Critical gaps are listed from `rubric.ts`.
- **Scope 1-8:**
  - `@google/genai` is added with a clear commit message.
  - Temperature is 0, with `responseMimeType` and a JSON schema generated from Zod.
  - There is one retry, then a readable `GeminiReviewError`.
  - The parser requires exactly the 28 rubric ids and puts them back in rubric order.
  - Items that fail an evidence check are kept as sent and flagged (`quote-too-long`, `missing-quote`, `missing-location`), not fixed quietly.
  - Quote check returns found, page-mismatch or none.
  - The ≤ 10 draft actions limit is enforced.
- **Tests:** `gemini.test.ts` uses a fake model caller, and no test makes a live API call.
- **Scope creep:** `scripts/ai-check.ts` and the `ai:check` script cover the manual run in the ticket's "How to test". There are no database writes.

Not verified: adding the Gemini variables to Vercel Preview and Production (scope item 1). That is outside the diff, so the plan owner should confirm it.

## Round 2

**CLEAN**, round 2.

**Checks**
- `npm run typecheck`: pass.
- `npm test`: pass (8 files, 89 tests).
- `npm run build`: pass.

**Findings:** none blocking or should-fix. Round 1 had two minor findings.
- #1 (STEP numbering): I accept the builder's reason. STEP 6 is already missing in the Gem v2.8 source, and a comment in the .md file would be sent to Gemini as part of the prompt.
- #2 (API key redaction): fixed in `src/ai/gemini.ts`. `geminiCaller` now wraps the SDK call in try/catch and passes the error through `redactError`. This replaces every occurrence of the key with `[redacted]` and keeps the numeric `status`. Two new tests in `src/ai/gemini.test.ts` cover this. The `describe()` text now only needs to trust that `geminiCaller` has already redacted.

Redaction only covers the message. It does not copy the original stack or `cause`. That is fine here, because `describe()` shows only the status and the message.

**Done when**
- Code review CLEAN, recorded in `tickets/reviews/06-review.md`: met once the builder saves this round 2 report under `## Round 2`.
- Nothing under `src/ai/` or `src/prompts/` reachable from browser code: met. Nothing changed in round 2 that affects this.
- Parser tests cover valid reply, missing id, extra id, long quote, score ≥ 1 with no quote, and invalid JSON: met.
- Quote-check tests cover found, page mismatch and not found: met.
- Manual run on the seed plan returns a valid draft: cannot tell. I did not call Gemini, as my rules forbid it. The builder or plan owner must run `npm run ai:check` and show the output.

**What I checked**
- The round 2 diff (`fcb00cd..HEAD` in `src/` and `scripts/`) read in full.
- The three checks above, run fresh.
- No new libraries, no database code, and no secrets added in this round.

Not verified: that the Gemini variables are set in Vercel Preview and Production (scope item 1). That is outside the diff, so the plan owner should confirm it.
