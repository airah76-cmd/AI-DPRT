# 13 · AI review with Claude instead of Gemini

**Build step:** 4 · **Depends on:** 06, 07, 09 · **Blocks:** 10, 12

Built on the ticket 07 branch with `main` merged in. It replaces ticket 07's merge: 07's code goes to `main` with this ticket, and 07's live check and Done-when items are done here, with Claude.

## Goal
"Run AI review" calls Anthropic Claude instead of Google Gemini. Everything after the reply stays the same.

## Scope
- New library `@anthropic-ai/sdk` (Anthropic's official one).
- `src/ai/gemini.ts` becomes `src/ai/claude.ts`. Model from `CLAUDE_MODEL`, key from `ANTHROPIC_API_KEY`.
- The reply is shaped by structured outputs, then checked by the same parser. Retry once, as before.
- Declined, cut-off and empty replies give a plain message and save nothing.
- The saved model name is the model that wrote the draft.
- Screen wording, `.env.example`, BRIEF.md, ARCHITECTURE.md, README.md, CLAUDE.md, the reviewer's instructions and ticket 10.
- Not changed: rubric, prompt `review-v1`, parser rules, quote check, database, scoring, officer verification.

## Decisions (plan owner, 3 Dec 2026)
- Switch the AI review from Gemini to Claude, default model `claude-opus-5-5`.
- The Gemini library `@google/genai` stays installed but unused until the plan owner says to remove it.

Builder's defaults, for the plan owner to correct:
- 270 s for the whole review (both tries), because Claude thinks before it answers; medium effort; reply up to 20,000 tokens.
- If Claude declines, Anthropic's recommended fallback model is used.
- `data/sample.ts`, the old sample-data note and the mockups keep their Gemini wording; ticket 12 deals with the sample data.

## Done when
- [x] Code review (Sonnet) is **CLEAN**, recorded in `reviews/13-review.md`
- [ ] Live check: `npm run ai:check` on the seed plan returns 28 items and at most 10 actions, inside the time limit; two quotes checked against `seed/seberang-perai.txt`
- [ ] Running on the seed plan creates 1 review, 28 pending scores and ≤ 10 draft actions, with the model name and versions
- [ ] Two runs show the repeat-run check on Plan detail
- [ ] A wrong key shows a plain error and saves nothing
- [ ] The action register (ticket 09) works on the real drafts
- [ ] Plan detail still matches its mockup, apart from the AI's name and the time shown

## How to test
1. Put `ANTHROPIC_API_KEY` in `.env` yourself (never in chat or git). `CLAUDE_MODEL` is `claude-opus-5-5`.
2. Open the Seberang Perai plan and click **Run AI review**. After a few minutes the Verify screen opens with scores, quotes and page badges. Plan detail shows the model name.
3. Run it again. Plan detail shows "x of 28 AI scores differ between runs".
4. Open the action register. Draft actions are listed, critical gaps first.
5. Ask Claude Code to set a wrong key locally and run it once. You should see an error and no new review.
