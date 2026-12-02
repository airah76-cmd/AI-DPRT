# Ticket 02 · Code review

## Round 1

**CLEAN**, round 1.

**Checks**
- typecheck: pass (no errors).
- test: no `test` script exists (`npm error Missing script: "test"`). The ticket does not ask for tests.
- build: pass.
- I did not run `seed:text` or `seed`. The seed needs the database, and I may not touch it.

**Findings**

| # | Severity | File:line | Problem | Fix |
|---|---|---|---|---|
| 1 | minor | `/c/Users/nooraidah.abdullah/Documents/ai-dprt/seed/seberang-perai.txt` p.9, item (d) | After "ii." there is no text, so the line is empty. This is probably a gap in the PDF or its font, but the extractor may have dropped text. | Compare p.9 item (d)(ii) with the PDF during the spot-check. If text is missing, fix `pageText` in `scripts/pdf-to-text.ts`. |
| 2 | minor | `/c/Users/nooraidah.abdullah/Documents/ai-dprt/scripts/seed.ts:56-70` | The seed inserts a `plans` row with no `audit_log` row. The ticket does not require one, and it is a creation done locally by a script. Later tickets should still write audit rows for plan changes. | None needed for this ticket. |

> **Builder note on #1:** not an extractor bug. The raw pdfjs items for page 9 are `"semak samun ;"`, then `"ii."`, then `"(e) pemantauan anjing liar ;"` on the next line, with no text run between them. Item (d)(ii) is blank in the source PDF itself, so the text file matches the PDF.
>
> **Builder note on #2:** agreed, no change. The audit log records changes to existing data (ticket 05); a one-off local seed insert is not an officer's change.

**Done when**
- **Code review CLEAN:** met by this review. The review file still has to be recorded as `tickets/reviews/02-review.md`.
- **17 page markers, text correct:** the markers are met. `grep` shows `[p.1]` to `[p.17]`, each once and in order, and `seed.ts` also checks this before inserting. The text accuracy spot-check of pages 2, 9 and 12 against the PDF is not done. Page 9 reads correctly Malay apart from the empty item (finding 1). Cannot tell on the rest until the officer compares.
- **Plan appears on the Plans screen:** cannot tell. It depends on ticket 04. The row has the correct PBT, title, year and the three missing documents, and it matches the `plans` schema.
- **`npm run seed` twice leaves one plan:** the logic is sound but I could not run it. It takes an advisory transaction lock, checks for an existing row by PBT, title and year, and returns without changing anything if one exists. It never overwrites or deletes. It needs a real run in Neon to confirm.

**What I checked**
- **Scope:** the diff has exactly the six scoped files. `tsx` and `pdfjs-dist` are the libraries the ticket names, and both are devDependencies.
- **Boundaries:** nothing under `src/` imports `scripts/` or `seed/`.
- **Secrets:** `DATABASE_URL` comes from `.env` through `--env-file`. `withDb` does not print the value, and `.env` is gitignored.
- **No SQL from user input:** the advisory-lock `sql` call uses a constant string. The other queries use drizzle's parameterised builders.
- **Error handling:**
  - Both scripts catch errors and print only the message, not a stack trace.
  - A missing text file, a missing page marker and an empty page each give a clear message.
- **Tsconfig:** it includes `scripts/**/*.ts`, so the scripts are type-checked.
- **PDF:** it is committed (250 KB).
