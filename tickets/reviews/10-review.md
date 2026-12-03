# Ticket 10 review

## Round 1

**CLEAN** (round 1)

Checks
- typecheck: pass
- npm test: pass (16 files, 157 tests)
- build: pass

Findings: no blocking or should-fix findings.

| # | Severity | File:line | Problem | Fix |
|---|---|---|---|---|
| 1 | minor | scripts/quality-rules.ts:5 | The comment says the dev endpoint ID is in ARCHITECTURE.md section 10. It is not there. That section only says "Neon dev branch". I could not check the ID against Neon (read-only review). If the ID is wrong, the script refuses to run, so it fails safe. | Fix the comment, or add the endpoint ID to ARCHITECTURE.md. |
| 2 | minor | scripts/set-vercel-env.mjs (untracked) | This file is not in the branch diff and is out of scope for ticket 10. I did not open it. | Check it for secrets, and do not commit it on this branch. |

Done when
- Code review CLEAN, recorded in `tickets/reviews/10-review.md`: this round is clean. The file does not exist yet, so the builder must save this report there under "## Round 1".
- Script runs end to end on the seed plan: cannot tell. I may not call Gemini or the database. The README reports a live run on 3 Dec 2026 (10/10 quotes, 5 of 28 scores changed, A–V flagged in both runs). That run is not mine to confirm.
- Results recorded in the README, including anything that missed its target: met. The README lists all four checks. It notes the 5 changed scores, the 2 quotes over 25 words, and that the manual PDF check is still to be done.

What I checked
- **Security:** the script runs only from the CLI. Its secrets come from `.env`, and no browser code is touched.
- **Dev-only guard:** `isDevDatabase` parses the URL hostname exactly. It accepts only the dev endpoint, direct or pooled, and the tests cover look-alike URLs.
- **Public text only:** the script refuses to send the plan to Gemini unless the saved plan text equals `seed/seberang-perai.txt` (BRIEF §8).
- **Audit and data loss:** the script saves reviews only through the app's `saveAiReviewIn`. That runs in one transaction with its audit rows, per its own doc comment. The script does not delete, accept or edit scores. `scripts/reports/` is git-ignored. The report file is opened with the `wx` flag, so it cannot overwrite an earlier report.
- **Officer in control:** the script accepts nothing. The sense-check totals come from `calculate()` in `scoring.ts`, not from the AI.
- **Failure cases:** a missing seed plan, a plan whose text differs from the public file, a missing Gemini key or model, a bad `--seed`, and a Gemini or save failure all print a message and exit non-zero. On a failure after the plan loads, the report file is still written, with a "NOT FINISHED" line.
- **Scope:** the `seed-plan.ts` refactor only moves constants, and `seed.ts` behaves as before. The `vitest.config.ts` change includes `scripts/**` tests. The npm script, `.gitignore` and README edits match the ticket. There are no new libraries.
- **Tests:** the new tests cover the dev-DB guard, the seeded sampling, the exact quote and page check, changed scores (null versus 0), and annex range and list parsing, including the "A - Vaksin" case.

**Builder notes (round 1)**
- 1: **Fixed** in the commit that adds this file (comment only). The endpoint ID was also checked against Neon (read-only): it belongs to the `dev` branch.
- 2: **Not changed.** The file was there before this ticket and is not part of it. It stays uncommitted.
