// Ticket 01 check: a transaction that updates and inserts, then hits an error,
// must leave no rows behind. Run with `npm run db:check-tx` (uses .env, i.e.
// the Neon dev branch). It writes nothing that survives: every change is rolled back.
import { eq } from 'drizzle-orm'
import { withDb } from '../src/db/client.ts'
import { auditLog, plans } from '../src/db/schema.ts'

const MARKER = `tx-check ${new Date().toISOString()}`

class ForcedError extends Error {}

async function main() {
  await withDb(async (db) => {
    let planId = ''
    try {
      await db.transaction(async (tx) => {
        const [plan] = await tx
          .insert(plans)
          .values({ pbtName: 'TX CHECK', title: MARKER, year: 2026, planText: '' })
          .returning({ id: plans.id })
        planId = plan.id
        await tx.update(plans).set({ pbtName: 'TX CHECK (updated)' }).where(eq(plans.id, planId))
        await tx.insert(auditLog).values({
          entity: 'plan',
          entityId: planId,
          field: 'pbt_name',
          oldValue: 'TX CHECK',
          newValue: 'TX CHECK (updated)',
        })
        // Inside the transaction the rows are visible…
        const seen = await tx.select({ id: plans.id }).from(plans).where(eq(plans.id, planId))
        if (seen.length !== 1) throw new Error('insert was not visible inside the transaction')
        // …then something goes wrong.
        throw new ForcedError('forced error')
      })
      throw new Error('the transaction did not fail as expected')
    } catch (error) {
      if (!(error instanceof ForcedError)) throw error
    }

    const planRows = await db.select({ id: plans.id }).from(plans).where(eq(plans.title, MARKER))
    const auditRows = await db.select({ id: auditLog.id }).from(auditLog).where(eq(auditLog.entityId, planId))
    if (planRows.length || auditRows.length) {
      throw new Error(`rollback failed: ${planRows.length} plan row(s), ${auditRows.length} audit row(s) left behind`)
    }
    console.log('PASS: update + insert + forced error left no rows behind (plans: 0, audit_log: 0).')
  })
}

main().catch((error: unknown) => {
  console.error('FAIL:', error instanceof Error ? error.message : error)
  process.exitCode = 1
})
