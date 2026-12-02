// Ticket 05 check: runs the manual-review and score functions against the
// database (the Neon dev branch in .env) and checks the audit log. Run with
// `npm run db:check-review`. Everything happens inside one transaction that is
// rolled back at the end, so nothing it writes survives.
import { and, eq, inArray } from 'drizzle-orm'
import { withDb, type Db } from '../src/db/client.ts'
import { auditLog, criterionScores, plans } from '../src/db/schema.ts'
import { createManualReviewIn, getReviewIn } from '../src/server/reviews.ts'
import { acceptScoreIn, editScoreIn } from '../src/server/scores.ts'

class Rollback extends Error {}

function check(ok: boolean, what: string) {
  if (!ok) throw new Error(what)
  console.log(`  ok  ${what}`)
}

async function main() {
  await withDb(async (outer) => {
    try {
      await outer.transaction(async (tx) => {
        // The functions take a database handle; inside this transaction their own
        // transactions become savepoints, which is what lets a failure be tested.
        const db = tx as unknown as Db
        const [plan] = await tx
          .insert(plans)
          .values({ pbtName: 'REVIEW CHECK', title: 'review-check', year: 2026, planText: '' })
          .returning({ id: plans.id })

        const created = await createManualReviewIn(db, plan.id)
        if (!created.ok) throw new Error(created.error)
        check(!created.reused, 'Score manually creates a new manual review')
        const reviewId = created.reviewId
        const again = await createManualReviewIn(db, plan.id)
        check(again.ok && again.reused && again.reviewId === reviewId, 'a second click opens the same unfinished review')

        const detail = await getReviewIn(db, reviewId)
        check(detail?.review.kind === 'manual', 'review kind is manual')
        check(detail?.scores.length === 28 && detail.scores.every((s) => s.status === 'pending' && s.aiScore === null), '28 pending items, no AI score')
        check(detail?.progress.done === 0 && detail.progress.total === 28, 'progress is 0 of 28')

        const [scoreRow] = await tx
          .select({ id: criterionScores.id })
          .from(criterionScores)
          .where(and(eq(criterionScores.reviewId, reviewId), eq(criterionScores.criterionId, '1.1')))
        const auditFor = (id: string) => tx.select().from(auditLog).where(eq(auditLog.entityId, id))

        const reviewAudit = await auditFor(reviewId)
        check(reviewAudit.length === 1 && reviewAudit[0].field === 'created', 'one review/created audit row')

        const noNote = await editScoreIn(db, { reviewId, criterionId: '1.2', score: 2, note: '  ' })
        check(!noNote.ok, 'an edit without a note is refused by the server')

        const accept = await acceptScoreIn(db, { reviewId, criterionId: '1.1' })
        check(!accept.ok, 'Accept is refused on a manual review')

        const edit = await editScoreIn(db, { reviewId, criterionId: '1.1', score: 2, note: 'Partly covered' })
        check(edit.ok && edit.score.finalScore === 2 && edit.score.status === 'edited', 'item 1.1 saved as 2, edited')
        const rows11 = await auditFor(scoreRow.id)
        check(
          rows11.length === 3 &&
            rows11.some((r) => r.field === 'final_score' && r.oldValue === null && r.newValue === '2') &&
            rows11.some((r) => r.field === 'final_note' && r.newValue === 'Partly covered') &&
            rows11.some((r) => r.field === 'status' && r.oldValue === 'pending' && r.newValue === 'edited'),
          'one audit row per changed field, with old and new values',
        )

        // Bypass the input check to make the UPDATE itself fail (score 5 breaks the 0–4 constraint).
        let failed = false
        try {
          await editScoreIn(db, { reviewId, criterionId: '1.1', score: 5, note: 'bad' })
        } catch {
          failed = true
        }
        check(failed, 'an update that breaks a constraint fails')
        check((await auditFor(scoreRow.id)).length === 3, 'the failed update wrote no audit row')

        for (const [i, s] of (detail?.scores ?? []).entries()) {
          if (s.criterionId === '1.1') continue
          const r = await editScoreIn(db, { reviewId, criterionId: s.criterionId, score: i % 5 === 4 ? null : i % 5, note: 'check' })
          if (!r.ok) throw new Error(r.error)
        }
        const done = await getReviewIn(db, reviewId)
        check(done?.progress.done === 28 && done.progress.complete, 'all 28 scored: review is complete')
        const next = await createManualReviewIn(db, plan.id)
        check(next.ok && !next.reused, 'Score manually after a complete review starts a new one')

        const scoreIds = (await tx.select({ id: criterionScores.id }).from(criterionScores).where(eq(criterionScores.reviewId, reviewId))).map((r) => r.id)
        const total = await tx.select({ id: auditLog.id }).from(auditLog).where(inArray(auditLog.entityId, scoreIds))
        console.log(`  ..  ${total.length} audit rows for the 28 items`)
        throw new Rollback()
      })
    } catch (error) {
      if (!(error instanceof Rollback)) throw error
    }
    const left = await outer.select({ id: plans.id }).from(plans).where(eq(plans.title, 'review-check'))
    check(left.length === 0, 'rolled back: nothing left in the database')
    console.log('PASS')
  })
}

main().catch((error: unknown) => {
  console.error('FAIL:', error instanceof Error ? error.message : error)
  process.exitCode = 1
})
