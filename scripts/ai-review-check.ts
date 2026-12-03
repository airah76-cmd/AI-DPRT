// Ticket 07 check: saves the test fixture reply as an AI review in the database
// in .env (Neon dev branch) and checks what was written. No AI call. Run with
// `npm run db:check-ai-review`. One transaction, rolled back at the end.
import { readFileSync } from 'node:fs'
import { asc, eq } from 'drizzle-orm'
import { generateReview } from '../src/ai/claude.ts'
import { withDb, type Db } from '../src/db/client.ts'
import { actions, auditLog, criterionScores, plans, reviews } from '../src/db/schema.ts'
import { getReviewIn, saveAiReviewIn } from '../src/server/review-store.ts'

class Rollback extends Error {}

function check(ok: boolean, what: string) {
  if (!ok) throw new Error(what)
  console.log(`  ok  ${what}`)
}

async function main() {
  const planText = readFileSync('seed/seberang-perai.txt', 'utf8')
  const reply = readFileSync('src/ai/fixtures/valid-reply.json', 'utf8')
  const result = await generateReview({ planText, systemPrompt: 'x', model: 'fake-model', callModel: async () => ({ text: reply, model: 'fake-model' }) })
  await withDb(async (outer) => {
    try {
      await outer.transaction(async (tx) => {
        const db = tx as unknown as Db
        const [plan] = await tx
          .insert(plans)
          .values({ pbtName: 'AI REVIEW CHECK', title: 'ai-review-check', year: 2026, planText })
          .returning({ id: plans.id, planText: plans.planText })

        const id = await saveAiReviewIn(db, plan, result)
        const [review] = await tx.select().from(reviews).where(eq(reviews.id, id))
        check(
          review.kind === 'ai' && review.modelName === 'fake-model' && review.promptVersion === 'review-v1' && review.rubricVersion === 'v2.8',
          'review records kind, model, prompt and rubric versions',
        )
        check(review.rawAiResponse !== null, 'the AI reply is kept')
        const scores = await tx.select().from(criterionScores).where(eq(criterionScores.reviewId, id))
        check(
          scores.length === 28 && scores.every((s) => s.status === 'pending' && s.finalScore === null && !s.finalIsNa && s.finalNote === ''),
          '28 pending scores with nothing decided for the officer',
        )
        const acts = await tx.select().from(actions).where(eq(actions.reviewId, id)).orderBy(asc(actions.sortOrder))
        check(acts.length === result.review.draft_actions.length && acts.length <= 10 && acts.every((a) => !a.confirmed && !a.discarded), `${acts.length} unconfirmed draft actions`)
        check((await tx.select().from(auditLog).where(eq(auditLog.entityId, id))).length === 1, 'one audit row')
        check((await getReviewIn(db, id))?.progress.done === 0, 'the Verify screen can load it')

        const second = await saveAiReviewIn(db, plan, result)
        check(second !== id, 'a second run is a new review')

        // Break the last score row: the insert fails, and nothing of this run may remain.
        const bad = { ...result, review: { ...result.review, criteria: result.review.criteria.map((c, i) => (i === 27 ? { ...c, score: 9 } : c)) } }
        let failed = false
        try {
          await saveAiReviewIn(db, plan, bad)
        } catch {
          failed = true
        }
        check(failed && (await tx.select().from(reviews).where(eq(reviews.planId, plan.id))).length === 2, 'a failed save leaves nothing behind')
        throw new Rollback()
      })
    } catch (error) {
      if (!(error instanceof Rollback)) throw error
    }
    const left = await outer.select({ id: plans.id }).from(plans).where(eq(plans.title, 'ai-review-check'))
    check(left.length === 0, 'rolled back: nothing left in the database')
    console.log('PASS')
  })
}

main().catch((error: unknown) => {
  console.error('FAIL:', error instanceof Error ? error.message : error)
  process.exitCode = 1
})
