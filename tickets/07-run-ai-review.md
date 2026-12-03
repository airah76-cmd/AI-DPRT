# 07 · Run AI review end to end

**Build step:** 4 · **Depends on:** 05, 06 · **Blocks:** 09, 10, 12

## Before it goes live
**Vercel Deployment Protection** is on (ARCHITECTURE.md §13 q3): Vercel Authentication for All Deployments, applied 3 Dec 2026. Keep it on: there is no app login, so an open URL would let anyone run reviews and use up the Gemini quota.

## Live Gemini check (carried from ticket 06)
**Order changed by the plan owner (3 Dec 2026): "Build first, key later".** This check was to come before any other work; it now runs after the build and before the merge. The ticket is not done until it passes.

Put `GEMINI_API_KEY` and `GEMINI_MODEL` in local `.env`, run `npm run ai:check` on the seed plan, and confirm it returns 28 items and up to 10 draft actions. Check two quotes against `seed/seberang-perai.txt`. Fix anything this finds in `src/ai/` as its own commit, and have it reviewed.

Also consider: the Verify screen flags only `page-mismatch` quotes. A quote not found in the plan text at all (`none` with a quote) probably needs a flag too.

## Goal
"Run AI review" on Plan detail calls Gemini for real, saves the draft, and opens the Verify screen.

## Scope
**Server** — `runAiReview(planId)` in `src/server/reviews.ts`:
1. Load the plan; build the prompt; call Gemini (ticket 06).
2. In one transaction insert:
   - `reviews` row with `kind = ai`, `rubric_version`, `prompt_version`, `model_name`, `documents_reviewed`, `ai_missing_documents`, `ai_policy_reference`, `raw_ai_response`
   - 28 `criterion_scores` rows, status `pending`, with quote-check results and `ai_flags`
   - up to 10 `actions` rows, `confirmed = false`, critical gaps first (`sort_order`)
3. Set the Vercel function `maxDuration` (300 s, see Decisions).
4. On failure nothing is saved and the officer sees the error.

**Screen** — Plan detail (`PlanDetail.dc.html`)
- Replace the simulated progress bar with a real running state: "Gemini is reading N pages… about 30–60 s"
- Disable the button while running; prevent double-submits
- Show the error message under the button if Gemini fails twice
- Show the real model name (from `GEMINI_MODEL`) instead of "Sample for now"
- On success, go to the Verify screen
- Remove `createSampleAiReview` from use

## Decisions (plan owner, 3 Dec 2026)
- `maxDuration` is 300 s so the one retry is not cut off; each Gemini call is limited to 130 s.
- A quote that is not in the plan text is flagged on Verify. Flags are shown in plain words.
- The code, not the AI, puts actions for critical items scored 0–1 first; otherwise Gemini's order is kept.
- `target_date` becomes the deadline only if it is a real date (YYYY-MM-DD); otherwise the deadline is blank.
- An action citing an unknown rubric item is kept without that number. `raw_ai_response` keeps the original.
- Every run creates a new review (needed for the repeat-run check).

## Done when
- [x] Live Gemini check (above) passes on the seed plan
- [x] Code review (Sonnet) is **CLEAN**, recorded in `reviews/07-review.md`
- [x] Running on the seed plan creates 1 review, 28 pending scores and ≤ 10 draft actions
- [x] The review records the model name, rubric version and prompt version
- [x] Two runs on the same plan show the repeat-run check on Plan detail
- [x] A forced failure (bad API key) shows an error and saves nothing
- [x] Deployment Protection decision made and applied (3 Dec 2026)
- [x] Screen still matches its mockup

## Walkthrough (3 Dec 2026, Neon `dev`, `gemini-3.5-flash-lite`)
- `gemini-3.8-flash` was busy (HTTP 503) for over half an hour. The plan owner chose `gemini-3.5-flash-lite`.
- Live check: 28 items, 10 actions, Lampiran A–V and the policy reference found. 12 of 14 quotes found on the cited page; the two not found (4.4, 6.4) join or shorten the plan's words and are flagged. Quotes 2.1 [p.1] and 6.1 [p.11] checked against the text.
- It found one fault: Gemini refuses a schema with a list of exactly 28 items. Fixed in bac7c5f.
- Two reviews in the app: 28 pending scores and 10 unconfirmed actions each, with model and versions. A double click made one review. Actions are critical gaps first in the ticket 09 register.
- **Repeat-run check: 10 of 28 AI scores differ.** The check works; the result is a quality concern for ticket 10.
- Wrong key: plain error on screen, no new review.

## How to test
1. Open the Seberang Perai plan and click **Run AI review**. A running message appears; after up to a minute the Verify screen opens.
2. Check that items have AI scores, quotes and page badges, and that Plan detail shows the model name.
3. Go back and run it again. Plan detail should show "x of 28 AI scores differ between runs".
4. Ask Claude Code to set a wrong Gemini key locally and run it once. You should see an error message and no new review in the list.
