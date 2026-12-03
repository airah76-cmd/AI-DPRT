# Ticket 09 review

## Round 1

**CLEAN**, round 1.

**Checks**
- `npm run typecheck`: pass
- `npm test`: pass (13 files, 126 tests)
- `npm run build`: pass

**Findings:** no blocking or should-fix findings.

| # | Severity | File:line | Problem | Fix |
|---|---|---|---|---|
| 1 | minor | src/lib/csv.ts:21 | The formula guard covers cells starting with `=`, `+`, `-` or `@` (after whitespace). It misses a leading tab or carriage return, which OWASP also lists as injection characters. | Add `\t` and `\r` to the guard, or ignore it. Plan and AI text rarely starts that way. |
| 2 | minor | scripts/set-vercel-env.mjs (untracked) | This file is not in the diff. It is a script about environment variables, so it could hold secrets. | Don't commit it unless you've checked it for secrets, or add it to .gitignore. |

**Done when**
- Code review CLEAN, recorded in `reviews/09-review.md`: this round is CLEAN. The builder still has to save the report.
- Confirm, edit, add and discard survive a reload and are in `audit_log`: met in code. `updateActionIn`, `addActionIn` and `discardActionIn` each write the change and the `audit_log` rows in the same transaction. `src/server/action-store.ts:116-139`, `:146-160` and `:164-173`. Not run against the database, since I may not run it.
- Discarded actions are still in the database with `discarded = true`: met. `discardActionIn` runs `UPDATE ... SET discarded = true`. There is no delete anywhere in the diff.
- Every item with a final score of 0–2 is covered by an action or listed as uncovered: met. `uncoveredItems` and `needsAction` in `src/lib/action-rules.ts:137-143`, using verified scores only, as the plan owner decided. The screen shows how many items are still pending.
- An 11th action is refused: met. The server checks the count inside the transaction, after locking the review row `FOR UPDATE`, at `action-store.ts:118-121`. The screen disables **Add action** at 10.
- Both CSVs open correctly in Excel, including Malay characters: cannot tell. The files have a BOM, a disclaimer line, CRLF line endings and correct quoting, and `src/lib/csv.test.ts` tests them. I did not open them in Excel.
- Screen still matches its mockup: cannot tell. I did not run the dev server or open `Actions.dc.html`. The kept elements are present: "x of N confirmed", the side form, the "Items now scored 3+" pill and required-field errors.

**What I checked**
- **Security.** `action-store.ts` and `export-store.ts` import `server-only`. Every server function validates with Zod, including a UUID regex on ids and bounded lengths. All SQL goes through drizzle. The screen shows generic error messages only, with no stack, SQL or keys.
- **Audit and data loss.** Add, update and discard each write the change and the `audit_log` rows in one transaction. There are no deletes and no migrations in the diff. `package.json` only gains the check script.
- **Officer in control.** There is no "accept all". Confirming needs owner, deadline and indicator, and the AI placeholder owner "To be confirmed by PBT" is rejected on both client and server. A confirmed action can't be saved without its required fields. Critical gaps and raised items come from `scoring.calculate` on verified final scores, not AI scores. An officer-written action starts confirmed only because it must have every required field.
- **Failure cases.** I checked a missing action, a discarded action, a missing review, validation errors, a failed save (the form keeps what was typed and shows the reason) and a failed export.
- **Scope.** `ARCHITECTURE.md` and `tickets/README.md` changed only as needed. `downloadCsv` is replaced by `downloadText`, and the Result export button is now live. There are no new libraries.
- **Tests.** I read the new rules and CSV code. `scripts/action-check.ts` (`npm run db:check-actions`) does a rolled-back database check. I did not run it, because it touches the database.

> **Builder note on #1:** Not changed. The guard allows any leading whitespace, so a tab or line break followed by a formula character is already caught. A tab followed by ordinary text is not a formula.

> **Builder note on #2:** Not part of this ticket; left untracked.
