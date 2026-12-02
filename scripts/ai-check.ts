// Ticket 06 check: sends the public seed plan to Gemini once and prints the
// checked draft, with flags and quote-check results. Writes nothing to the
// database. Run with `npm run ai:check`. Uses GEMINI_API_KEY and GEMINI_MODEL
// from .env. Data rule (BRIEF.md section 8): only public or dummy plan text.
import { readFileSync } from 'node:fs'
import { buildSystemPrompt } from '../src/ai/build-prompt.ts'
import { reviewPlanWithGemini, GeminiReviewError } from '../src/ai/gemini.ts'
import { checkQuote, splitPages } from '../src/ai/quote-check.ts'
import { PROMPT_VERSION } from '../src/prompts/review-schema.ts'

const PLAN_FILE = 'seed/seberang-perai.txt'

async function main() {
  const template = readFileSync('src/prompts/review-v1.md', 'utf8')
  const planText = readFileSync(PLAN_FILE, 'utf8')
  const pages = splitPages(planText)
  console.log(`Plan: ${PLAN_FILE} (${pages.length} pages) · prompt ${PROMPT_VERSION}`)
  console.log('Calling Gemini…')

  const started = Date.now()
  const { review, model, attempts } = await reviewPlanWithGemini(planText, buildSystemPrompt(template))
  console.log(`Model ${model} · ${attempts} attempt(s) · ${((Date.now() - started) / 1000).toFixed(1)} s\n`)

  console.log('Documents reviewed:', JSON.stringify(review.documents_reviewed))
  console.log('Missing documents:', review.missing_documents.length ? review.missing_documents.join('; ') : '(none)')
  console.log('Policy reference:', review.policy_reference ?? '(none)')
  console.log()

  const counts = { found: 0, 'page-mismatch': 0, none: 0, flagged: 0 }
  for (const c of review.criteria) {
    const qc = checkQuote(c.quote, c.location, pages)
    if (c.quote.trim()) counts[qc.status]++
    if (c.flags.length) counts.flagged++
    const score = c.score === null ? 'N/A' : String(c.score)
    const flags = c.flags.length ? ` FLAGS: ${c.flags.join(', ')}` : ''
    console.log(`${c.id.padEnd(4)} score ${score.padEnd(3)} ${qc.note}${flags}`)
    if (c.quote) console.log(`     "${c.quote}" — ${c.location}`)
    console.log(`     note: ${c.note}${c.linked_agency ? ` (linked: ${c.linked_agency})` : ''}`)
  }

  console.log(`\nDraft actions (${review.draft_actions.length}):`)
  review.draft_actions.forEach((a, i) => {
    console.log(`${i + 1}. [${a.criteria_addressed.join(', ')}] ${a.description}`)
    console.log(`   owner: ${a.owner} · indicator: ${a.indicator} · target: ${a.target_date}`)
  })

  console.log(
    `\nSummary: ${review.criteria.length} items · quotes found ${counts.found}, page mismatch ${counts['page-mismatch']}, not found ${counts.none} · ${counts.flagged} item(s) flagged`,
  )
}

main().catch((e) => {
  console.error(e instanceof GeminiReviewError ? `FAILED: ${e.message}` : e)
  process.exit(1)
})
