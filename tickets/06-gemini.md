# 06 · Gemini client, prompt and parser

**Build step:** 4 · **Depends on:** 03 · **Blocks:** 07

## Goal
Server-only code that sends a plan to Gemini and returns a validated draft review — or a clear error. No database writes in this ticket.

## Scope
1. Install `@google/genai`. Add `GEMINI_API_KEY` and `GEMINI_MODEL` to local `.env` and Vercel (Preview and Production).
2. `src/prompts/review-v1.md` — Gem v2.8 instructions (BRIEF.md Appendix A) with the changes in BRIEF.md §8: STEP 4/5 filled from `rubric.ts`, OUTPUT FORMAT replaced by the schema. `PROMPT_VERSION = "review-v1"`.
3. `src/prompts/review-schema.ts` — one Zod schema for the output in ARCHITECTURE.md §7, plus the JSON schema sent to Gemini:
   `documents_reviewed`, `missing_documents`, `policy_reference`, `criteria` (exactly 28), `draft_actions` (≤ 10). No totals, ratings or gap flags.
4. `src/ai/build-prompt.ts` — `review-v1.md` + `rubric.ts` → system prompt.
5. `src/ai/gemini.ts` — model from `GEMINI_MODEL` (never hard-coded); temperature 0; `responseMimeType: "application/json"` + response schema; retry **once** if the reply fails validation; then throw a readable error.
6. `src/ai/parse-review.ts` — Zod validation plus checks:
   - all 28 ids from `rubric.ts`, no extras, no duplicates
   - quote ≤ 25 words
   - score ≥ 1 needs a quote and a location
   - items that fail a check are **kept and flagged** for the officer, not fixed quietly. Each item returns a list of flag reasons (e.g. `quote-too-long`, `missing-location`), saved to `criterion_scores.ai_flags` in ticket 07.
7. `src/ai/quote-check.ts` — finds each quote in the plan text and checks the cited `[p.N]` → `found` / `page-mismatch` / `none`.
8. Tests for the parser and quote check using saved sample replies (no live API calls in tests).

## Done when
- [ ] Code review (Sonnet) is **CLEAN**, recorded in `reviews/06-review.md`
- [ ] Nothing under `src/ai/` or `src/prompts/` is reachable from browser code
- [ ] Parser tests cover: valid reply, missing id, extra id, long quote, score ≥ 1 with no quote, invalid JSON
- [ ] Quote-check tests cover found, page mismatch and not found
- [ ] A manual run on the seed plan returns a valid draft. **Moved to the start of ticket 07** (plan owner's decision, 3 Dec 2026): the Gemini key could not be set locally during ticket 06. `npm run ai:check` is ready to run.

## How to test
1. Run `npm test`. The parser and quote-check tests should pass.
2. Ask Claude Code to run the Gemini call once on the seed plan and print the result. You should see 28 items, each with a score, quote and page, and up to 10 draft actions.
3. Check two of the quotes against `seed/seberang-perai.txt`. They should appear on the page cited.
