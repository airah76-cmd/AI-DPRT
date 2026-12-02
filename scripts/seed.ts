// Ticket 02: loads the public Seberang Perai plan into `plans`.
// Run `npm run seed:text` first, then `npm run seed` (uses DATABASE_URL from
// .env, i.e. the Neon dev branch). Runs locally only; the app never imports it.
//
// Safe to run twice: if the plan already exists (same PBT, title and year) the
// script leaves it alone and says so. It never overwrites or deletes a plan:
// changing plan_text under an existing review would bypass the audit log and
// could break that review's quotes and page references.
import { readFile } from 'node:fs/promises'
import { and, eq, sql } from 'drizzle-orm'
import { withDb } from '../src/db/client.ts'
import { plans, type NewPlanRow } from '../src/db/schema.ts'

const TEXT_PATH = 'seed/seberang-perai.txt'
const EXPECTED_PAGES = 17

const SEED_PLAN = {
  pbtName: 'Majlis Bandaraya Seberang Perai',
  title: 'Pelan Pengurusan Bencana (main text)',
  year: 2018,
  missingDocuments: [
    'Lampiran A–V',
    'Perintah Tetap Operasi (PTO) Banjir',
    'Pelan bencana daerah',
  ],
} satisfies Omit<NewPlanRow, 'planText'>

/** Checks the text has [p.1] … [p.17], each once and in order. */
function checkPageMarkers(text: string): void {
  const found = [...text.matchAll(/^\[p\.(\d+)\]$/gm)].map((m) => Number(m[1]))
  const expected = Array.from({ length: EXPECTED_PAGES }, (_, i) => i + 1)
  if (found.join(',') !== expected.join(',')) {
    throw new Error(
      `${TEXT_PATH} should have page markers [p.1] to [p.${EXPECTED_PAGES}] in order; found ${found.length} ` +
        `(${found.slice(0, 5).join(', ')}${found.length > 5 ? ', …' : ''}). Run \`npm run seed:text\` again.`,
    )
  }
}

async function main() {
  let planText: string
  try {
    planText = (await readFile(TEXT_PATH, 'utf8')).trim()
  } catch {
    throw new Error(`${TEXT_PATH} not found. Run \`npm run seed:text\` first.`)
  }
  checkPageMarkers(planText)

  await withDb((db) =>
    db.transaction(async (tx) => {
      // Two runs at the same moment wait for each other here, so neither can
      // miss the other's insert. The lock is released when the transaction ends.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('ai-dprt seed: seberang perai'))`)

      const existing = await tx
        .select({ id: plans.id, planText: plans.planText })
        .from(plans)
        .where(
          and(eq(plans.pbtName, SEED_PLAN.pbtName), eq(plans.title, SEED_PLAN.title), eq(plans.year, SEED_PLAN.year)),
        )
      if (existing.length) {
        console.log(`Already seeded: plan ${existing[0].id} exists. Nothing changed.`)
        if (existing.some((row) => row.planText !== planText)) {
          console.warn(`Note: ${TEXT_PATH} differs from the saved plan text. The saved text was kept.`)
        }
        return
      }

      const [row] = await tx
        .insert(plans)
        .values({ ...SEED_PLAN, planText })
        .returning({ id: plans.id })
      console.log(`Seeded plan ${row.id}: ${SEED_PLAN.pbtName}, ${SEED_PLAN.title} (${SEED_PLAN.year}).`)
    }),
  )
}

main().catch((error: unknown) => {
  console.error('FAIL:', error instanceof Error ? error.message : error)
  process.exitCode = 1
})
