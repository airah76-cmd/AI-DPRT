// Ticket 10: the quality checks of BRIEF.md section 4, on the public seed plan.
// Run with `npm run quality-check`. Uses GEMINI_API_KEY, GEMINI_MODEL and
// DATABASE_URL from .env, and stops unless DATABASE_URL is the Neon dev branch.
//
// Runs the AI review twice through the app's own code and saves both as normal
// AI reviews on dev (every score still pending). It reads them back for the
// checks, prints the results and writes them to scripts/reports/ (git-ignored).
// It accepts nothing and deletes nothing.
//
// `npm run quality-check -- --seed 123` repeats the random choice of items.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { and, asc, eq } from 'drizzle-orm'
import { buildSystemPrompt } from '../src/ai/build-prompt.ts'
import { geminiConfig, reviewPlanWithGemini } from '../src/ai/gemini.ts'
import { splitPages } from '../src/ai/quote-check.ts'
import { withDb } from '../src/db/client.ts'
import { plans, reviews } from '../src/db/schema.ts'
import { ALL_ITEMS } from '../src/rubric.ts'
import { calculate, formatScore } from '../src/scoring.ts'
import { getReviewIn, saveAiReviewIn } from '../src/server/review-store.ts'
import { annexesNotFlagged, changedScores, isDevDatabase, quoteIsExact, sample } from './quality-rules.ts'
import { SEED_PLAN, TEXT_PATH } from './seed-plan.ts'

const REPORT_DIR = 'scripts/reports'
const SAMPLE_SIZE = 10
const QUOTE_TARGET = 9
/** The earlier manual test (BRIEF.md section 7). */
const MANUAL = { score: 28, rating: 'Initial', rubric: 'v2.6' }

const lines: string[] = []
/** Prints a line and keeps it for the report file. */
function say(line = '') {
  console.log(line)
  lines.push(line)
}

function sampleSeed(): number {
  const at = process.argv.indexOf('--seed')
  if (at === -1) return Math.floor(Math.random() * 1_000_000)
  const value = process.argv[at + 1] ?? ''
  if (!/^\d{1,9}$/.test(value)) throw new Error('--seed needs a whole number, for example --seed 123.')
  return Number(value)
}

const sameText = (a: string, b: string) => a.replace(/\r\n/g, '\n').trim() === b.replace(/\r\n/g, '\n').trim()

/**
 * The seed plan as saved on dev. Its text must be the public text in the repo,
 * so a plan someone has edited is never sent to Gemini (BRIEF.md section 8).
 */
async function loadSeedPlan() {
  const rows = await withDb((db) =>
    db
      .select({ id: plans.id, planText: plans.planText })
      .from(plans)
      .where(and(eq(plans.pbtName, SEED_PLAN.pbtName), eq(plans.title, SEED_PLAN.title), eq(plans.year, SEED_PLAN.year)))
      .orderBy(asc(plans.createdAt)),
  )
  if (rows.length === 0) throw new Error('The seed plan is not in the dev database. Run `npm run seed` first.')
  const publicText = readFileSync(TEXT_PATH, 'utf8')
  const plan = rows.find((row) => sameText(row.planText, publicText))
  if (!plan) throw new Error(`The seed plan's saved text differs from ${TEXT_PATH}, so it was not sent to Gemini.`)
  return plan
}

/** One AI review: same Gemini code and same save as the app, then read back from the database. */
async function runReview(n: number, plan: { id: string; planText: string }, systemPrompt: string) {
  console.log(`Run ${n} of 2: calling Gemini…`)
  const started = Date.now()
  const result = await reviewPlanWithGemini(plan.planText, systemPrompt)
  const seconds = ((Date.now() - started) / 1000).toFixed(0)
  const { id, detail, row } = await withDb(async (db) => {
    const id = await saveAiReviewIn(db, plan, result)
    const detail = await getReviewIn(db, id)
    const [row] = await db
      .select({ aiMissingDocuments: reviews.aiMissingDocuments, modelName: reviews.modelName, rubricVersion: reviews.rubricVersion, promptVersion: reviews.promptVersion })
      .from(reviews)
      .where(eq(reviews.id, id))
    return { id, detail, row }
  })
  if (!detail || !row || detail.scores.length !== ALL_ITEMS.length) throw new Error(`Run ${n} was saved as review ${id} but could not be read back in full.`)
  say(`- Run ${n}: review ${id} · model ${row.modelName} · rubric ${row.rubricVersion} · prompt ${row.promptVersion} · ${result.attempts} attempt(s), ${seconds} s`)
  return {
    missing: row.aiMissingDocuments,
    scores: detail.scores,
    byId: Object.fromEntries(detail.scores.map((s) => [s.criterionId, s.aiScore])) as Record<string, number | null>,
  }
}

type Run = Awaited<ReturnType<typeof runReview>>

const show = (score: number | null) => (score === null ? 'N/A' : String(score))

function quoteAccuracy(run: Run, planText: string, seed: number) {
  say('\n## 1. Quote accuracy (run 1)\n')
  const pages = splitPages(planText)
  const scored = run.scores.filter((s) => s.aiScore !== null && s.aiScore >= 1)
  const picked = sample(scored, SAMPLE_SIZE, seed)
  let right = 0
  picked.forEach((s, i) => {
    const check = quoteIsExact(s.aiQuote, s.aiLocation, pages)
    if (check.ok) right++
    say(`${i + 1}. [ ] ${s.criterionId} · score ${show(s.aiScore)} · ${check.ok ? 'RIGHT' : 'WRONG'}: ${check.note}${s.aiFlags.length ? ` · flags: ${s.aiFlags.join(', ')}` : ''}`)
    say(`   "${s.aiQuote}" — ${s.aiLocation || '(no location)'}`)
  })
  say(`\nSample: ${picked.length} of ${scored.length} items with a score of 1 or more (repeat with --seed ${seed}).`)
  if (picked.length < SAMPLE_SIZE) say(`Result: ${right} of ${picked.length} right. CANNOT JUDGE: the target needs ${SAMPLE_SIZE} scored items.`)
  else say(`Result: ${right} of ${SAMPLE_SIZE} right · target ${QUOTE_TARGET} · ${right >= QUOTE_TARGET ? 'TARGET MET' : 'TARGET MISSED'}`)
  say('The check ignores spacing, capitals and dash styles. Officer: tick each item after checking it against the PDF.')
}

function stability(first: Run, second: Run) {
  say('\n## 2. Stability (run 1 against run 2)\n')
  const changed = changedScores(first.byId, second.byId)
  say(`Result: ${changed.length} of ${ALL_ITEMS.length} scores changed · target few or none (officer to judge)`)
  for (const c of changed) say(`- ${c.id}: ${show(c.first)} → ${show(c.second)}`)
}

function missingAnnexes(runs: Run[]) {
  say('\n## 3. Missing annexes (Lampiran A–V in ai_missing_documents)\n')
  runs.forEach((run, i) => {
    const left = annexesNotFlagged(run.missing)
    say(`Run ${i + 1}: ${left.length === 0 ? 'TARGET MET, all of A–V flagged' : `TARGET MISSED, not flagged: ${left.join(', ')}`}`)
    for (const doc of run.missing) say(`- ${doc}`)
    if (run.missing.length === 0) say('- (the AI listed nothing)')
  })
}

function senseCheck(runs: Run[]) {
  say('\n## 4. Sense check (AI draft scores, not an official result)\n')
  say(`Earlier manual test: ${MANUAL.score}/100, ${MANUAL.rating} (rubric ${MANUAL.rubric}). Expect the draft to be somewhat higher.`)
  runs.forEach((run, i) => {
    const w = calculate(run.byId)
    const diff = w.overall - MANUAL.score
    say(
      `Run ${i + 1}: ${formatScore(w.overall)}/100, ${w.rating}${w.capped ? ' (capped)' : ''} · ${diff >= 0 ? '+' : ''}${formatScore(diff)} points · ` +
        `rating ${w.rating === MANUAL.rating ? 'same' : 'differs'} · critical gaps: ${w.criticalGaps.map((g) => g.code).join(', ') || 'none'}`,
    )
  })
}

async function main() {
  const seed = sampleSeed()
  if (!isDevDatabase(process.env.DATABASE_URL)) throw new Error('DATABASE_URL is not the Neon dev branch. Nothing was run.')
  geminiConfig() // stop now, not after loading the plan, when the key or model is missing
  const systemPrompt = buildSystemPrompt(readFileSync('src/prompts/review-v1.md', 'utf8'))
  const plan = await loadSeedPlan()

  const now = new Date().toISOString()
  say(`# AI-DPRT quality check, ${now}\n`)
  say('Draft for officer verification. Not an official assessment.\n')
  say(`Plan: ${SEED_PLAN.pbtName}, ${SEED_PLAN.title} (${SEED_PLAN.year})`)
  try {
    const first = await runReview(1, plan, systemPrompt)
    const second = await runReview(2, plan, systemPrompt)
    quoteAccuracy(first, plan.planText, seed)
    stability(first, second)
    missingAnnexes([first, second])
    senseCheck([first, second])
  } catch (error) {
    say(`\nNOT FINISHED: ${error instanceof Error ? error.message.split('\n')[0].slice(0, 300) : 'unknown error'}`)
    process.exitCode = 1
  } finally {
    mkdirSync(REPORT_DIR, { recursive: true })
    const file = `${REPORT_DIR}/quality-check-${now.replace(/[:.]/g, '-')}.md`
    writeFileSync(file, lines.join('\n') + '\n', { flag: 'wx' })
    console.log(`\nReport: ${file}`)
  }
}

main().catch((error: unknown) => {
  console.error('FAIL:', error instanceof Error ? error.message : error)
  process.exitCode = 1
})
