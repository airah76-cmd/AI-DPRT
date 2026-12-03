// Ticket 11: database work behind "Edit plan details". Kept apart from plans.ts
// so scripts/plan-check.ts can run it inside a rolled-back transaction.
import '@tanstack/react-start/server-only'
import { eq } from 'drizzle-orm'
import type { Db } from '../db/client.ts'
import { plans } from '../db/schema.ts'
import { planChanges } from '../lib/plan-changes'
import { fieldErrors, planChangesSchema, type PlanChangesInput, type PlanFieldErrors } from '../lib/plan-schema'
import { UUID } from '../lib/score-rules'
import { logChanges } from './audit'

export type UpdatePlanResult = { ok: true } | { ok: false; errors: PlanFieldErrors; message?: string }

/** Saves the changed fields and one audit row for each, together or not at all. */
export async function updatePlanIn(db: Db, planId: string, changes: PlanChangesInput): Promise<UpdatePlanResult> {
  // Checked again here: the browser's checks can be skipped by anyone calling the endpoint.
  const parsed = planChangesSchema.safeParse(changes)
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error), message: 'Nothing was saved. Check the fields and try again.' }
  const gone: UpdatePlanResult = { ok: false, errors: {}, message: 'This plan no longer exists.' }
  if (!UUID.test(planId)) return gone
  return db.transaction(async (tx) => {
    // The lock keeps the logged old values true when two edits arrive at once.
    const [plan] = await tx.select().from(plans).where(eq(plans.id, planId)).for('update')
    if (!plan) return gone
    const { set, log } = planChanges(plan, parsed.data)
    if (log.length > 0) {
      await tx.update(plans).set(set).where(eq(plans.id, planId))
      await logChanges(tx, 'plan', planId, log)
    }
    return { ok: true }
  })
}
