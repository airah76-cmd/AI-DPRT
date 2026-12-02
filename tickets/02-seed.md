# 02 · Seed script (PDF → text → plan)

**Build step:** 2 · **Depends on:** 01 · **Blocks:** 10

## Before you start
**The PDF is not in the repo yet.** The plan owner adds the public Seberang Perai plan as `seed/pelan-pengurusan-bencana.pdf` (BRIEF.md §0). This ticket cannot start without it.

## Goal
The public Seberang Perai plan (2018) is loaded as a plan in the database, with `[p.N]` page markers, so the rest of the build has real text to work on.

## Scope
1. Commit `seed/pelan-pengurusan-bencana.pdf` (public document).
2. `scripts/pdf-to-text.ts` — uses `pdfjs-dist` to extract text page by page and writes `seed/seberang-perai.txt` with `[p.1]`, `[p.2]` … at the start of each page.
3. `scripts/seed.ts` — inserts one `plans` row: PBT *Majlis Bandaraya Seberang Perai*, title *Pelan Pengurusan Bencana (main text)*, year 2018, the text file, and missing documents *Lampiran A–V*, *Perintah Tetap Operasi (PTO) Banjir*, *Pelan bencana daerah*.
4. Seed script is safe to run twice (does not create a duplicate plan).
5. npm scripts: `seed:text`, `seed`. Install `tsx` to run them.
6. Runs locally only; nothing under `scripts/` or `seed/` is imported by the app.

## Done when
- [ ] Code review (Sonnet) is **CLEAN**, recorded in `reviews/02-review.md`
- [ ] `seed/seberang-perai.txt` has 17 page markers, `[p.1]` to `[p.17]`, and the text reads correctly (spot-check 3 pages against the PDF)
- [ ] The plan appears on the Plans screen once ticket 04 is done
- [ ] Running `npm run seed` twice leaves one plan

## How to test
1. Run `npm run seed:text`, then open `seed/seberang-perai.txt`.
2. Pick pages 2, 9 and 12. Compare a few lines on each with the PDF. Malay words and punctuation should match.
3. Run `npm run seed` twice. In the Neon console, the `plans` table should have exactly one Seberang Perai row.
