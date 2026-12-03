// Ticket 11 check: runs updatePlan against the database (the Neon dev branch in
// .env) and checks the audit log. Run with `npm run db:check-plan`. Everything
// happens inside one transaction that is rolled back, so nothing survives.
import { eq } from 'drizzle-orm'
import { withDb, type Db } from '../src/db/client.ts'
import { auditLog, plans } from '../src/db/schema.ts'
import { updatePlanIn } from '../src/server/plan-store.ts'

class Rollback extends Error {}

function check(ok: boolean, what: string) {
  if (!ok) throw new Error(what)
  console.log(`  ok  ${what}`)
}

async function main() {
  await withDb(async (outer) => {
    try {
      await outer.transaction(async (tx) => {
        const db = tx as unknown as Db
        const [{ id }] = await tx
          .insert(plans)
          .values({ pbtName: 'PLAN CHECK', title: 'plan-check', year: 2026, planText: '[p.1]\r\nOld', missingDocuments: ['Lampiran A'] })
          .returning({ id: plans.id })
        const saved = async () => (await tx.select().from(plans).where(eq(plans.id, id)))[0]
        const audits = () => tx.select().from(auditLog).where(eq(auditLog.entityId, id))

        check((await updatePlanIn(db, id, { year: 2018 })).ok && (await saved()).year === 2018, 'a changed year is saved')
        const [first, ...others] = await audits()
        check(others.length === 0 && first.entity === 'plan' && first.field === 'year' && first.oldValue === '2026' && first.newValue === '2018', 'the year change is one audit row')
        check((await updatePlanIn(db, id, { year: 2018, planText: '[p.1]\nOld' })).ok && (await audits()).length === 1, 'saving the same values logs nothing')
        check((await saved()).planText === '[p.1]\r\nOld', 'an unchanged plan text is left as it was')
        check(!(await updatePlanIn(db, id, { title: 'New', year: 1900 })).ok && (await saved()).title === 'plan-check', 'one bad field saves nothing')
        check((await updatePlanIn(db, id, { planText: '[p.1]\nNew', missingDocuments: [] })).ok, 'text and documents change together')
        const log = await audits()
        check(log.some((a) => a.field === 'plan_text' && a.oldValue === '[p.1]\r\nOld' && a.newValue === '[p.1]\nNew'), 'the full old and new text is logged')
        check(log.some((a) => a.field === 'missing_documents' && a.oldValue === '["Lampiran A"]' && a.newValue === '[]'), 'the document list is logged')
        check(!(await updatePlanIn(db, '00000000-0000-4000-8000-000000000000', { year: 2018 })).ok, 'an unknown plan is refused')
        check(!(await updatePlanIn(db, 'nonsense', { year: 2018 })).ok, 'a bad plan id is refused')
        throw new Rollback()
      })
    } catch (error) {
      if (!(error instanceof Rollback)) throw error
    }
    const left = await outer.select({ id: plans.id }).from(plans).where(eq(plans.title, 'plan-check'))
    check(left.length === 0, 'rolled back: nothing left in the database')
    console.log('PASS')
  })
}

main().catch((error: unknown) => {
  console.error('FAIL:', error instanceof Error ? error.message : error)
  process.exitCode = 1
})
