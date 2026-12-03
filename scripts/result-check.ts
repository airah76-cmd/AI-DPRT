// Ticket 08 check: runs the result and policy functions against the database
// (the Neon dev branch in .env). Run with `npm run db:check-result`. Everything
// happens inside one transaction that is rolled back, so nothing survives.
import { and, eq } from 'drizzle-orm'
import { withDb, type Db } from '../src/db/client.ts'
import { auditLog, plans, reviews } from '../src/db/schema.ts'
import { createManualReviewIn, editScoreIn } from '../src/server/review-store.ts'
import { confirmPolicyIn, correctPolicyIn, getResultIn } from '../src/server/result-store.ts'
import { ALL_ITEMS } from '../src/rubric.ts'
import { formatScore } from '../src/scoring.ts'

class Rollback extends Error {}

function check(ok: boolean, what: string) {
  if (!ok) throw new Error(what)
  console.log(`  ok  ${what}`)
}

const MOCKUP = [2, 1, 0, 1, 0, 3, 2, 2, 1, 0, 1, 2, 2, 1, 0, 0, 1, 0, 1, 2, 0, 0, 1, 0, 2, 1, 1, 0]

async function main() {
  await withDb(async (outer) => {
    try {
      await outer.transaction(async (tx) => {
        const db = tx as unknown as Db
        const [plan] = await tx
          .insert(plans)
          .values({ pbtName: 'RESULT CHECK', title: 'result-check', year: 2026, planText: '', missingDocuments: ['Lampiran A'] })
          .returning({ id: plans.id })
        const created = await createManualReviewIn(db, plan.id)
        if (!created.ok) throw new Error(created.error)
        const id = created.reviewId
        const score = async (criterionId: string, value: number) => {
          const r = await editScoreIn(db, { reviewId: id, criterionId, score: value, note: 'check' })
          if (!r.ok) throw new Error(r.error)
        }
        const saved = async () => (await tx.select().from(reviews).where(eq(reviews.id, id)))[0]
        const audits = async (entityId: string, field: string) =>
          tx.select().from(auditLog).where(and(eq(auditLog.entityId, entityId), eq(auditLog.field, field)))

        check((await getResultIn(db, '00000000-0000-4000-8000-000000000000')) === null, 'an unknown review gives nothing')

        for (const [i, item] of ALL_ITEMS.entries()) if (i < 27) await score(item.id, MOCKUP[i])
        const partial = await getResultIn(db, id)
        check(partial?.result.progress.complete === false && partial.result.progress.done === 27, '27 of 28: provisional')
        check((await saved()).overallScore === null && (await saved()).rating === null, 'nothing saved while provisional')

        await score(ALL_ITEMS[27].id, MOCKUP[27])
        const full = await getResultIn(db, id)
        check(
          !!full && formatScore(full.result.working.overall) === '24.2' && full.result.working.rating === 'Initial' && full.result.working.criticalGaps.length === 5,
          'mockup scores give 24.2, Initial, 5 critical gaps',
        )
        check((await saved()).overallScore === 24.19 && (await saved()).rating === 'Initial', 'complete: overall_score 24.19 and rating saved')
        await getResultIn(db, id)
        check((await audits(id, 'overall_score')).length === 1, 'opening it again saves and logs nothing more')

        await score('4.2', 3)
        const after = await getResultIn(db, id)
        check(after?.result.working.criticalGaps.length === 4 && (await saved()).overallScore === 27, '4.2 from 0 to 3: score and gap count change')
        check((await audits(id, 'overall_score')).some((a) => a.oldValue === '24.19' && a.newValue === '27'), 'the score change is logged')
        check(after?.missingDocuments[0].source === 'officer', 'missing documents are labelled')

        const planRef = async () => (await tx.select().from(plans).where(eq(plans.id, plan.id)))[0].policyReference
        await tx.update(reviews).set({ aiPolicyReference: 'Arahan MKN No. 20', policyReferenceLocation: 'p.2' }).where(eq(reviews.id, id))
        check(!(await confirmPolicyIn(db, id, 'something else')).ok, 'a value the officer did not see is not confirmed')
        check((await confirmPolicyIn(db, id, 'Arahan MKN No. 20')).ok && (await saved()).policyConfirmed, 'confirm is saved')
        check((await planRef()) === 'Arahan MKN No. 20', 'confirm copies the reference to the plan')
        check((await saved()).policyReferenceLocation === 'p.2', 'confirm keeps the location')
        const reloaded = await getResultIn(db, id)
        check(reloaded?.policy.confirmed === true, 'a reload shows it as confirmed')
        await confirmPolicyIn(db, id, 'Arahan MKN No. 20')
        check((await audits(id, 'policy_confirmed')).length === 1, 'confirming twice logs once')
        check(!(await correctPolicyIn(db, id, '  ')).ok, 'a blank correction is refused')
        check((await correctPolicyIn(db, id, ' NADMA 1 ')).ok && (await planRef()) === 'NADMA 1', 'a correction is saved and copied to the plan')
        check((await saved()).policyReferenceLocation === null, 'a correction clears the old location')
        check((await audits(id, 'ai_policy_reference')).some((a) => a.oldValue === 'Arahan MKN No. 20' && a.newValue === 'NADMA 1'), 'the correction is logged on the review')
        check((await audits(plan.id, 'policy_reference')).length === 2, 'plan changes are logged')
        throw new Rollback()
      })
    } catch (error) {
      if (!(error instanceof Rollback)) throw error
    }
    const left = await outer.select({ id: plans.id }).from(plans).where(eq(plans.title, 'result-check'))
    check(left.length === 0, 'rolled back: nothing left in the database')
    console.log('PASS')
  })
}

main().catch((error: unknown) => {
  console.error('FAIL:', error instanceof Error ? error.message : error)
  process.exitCode = 1
})
