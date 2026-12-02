// Ticket 05: the one helper that writes audit_log. Always call it with the
// transaction (`tx`) that makes the change, so a failed change leaves no audit
// row and a failed audit write undoes the change (ARCHITECTURE.md §5).
import type { Db } from '../db/client.ts'
import { auditLog } from '../db/schema.ts'
import type { FieldChange } from '../lib/score-rules'

/** The handle `db.transaction(async (tx) => …)` passes to its callback. */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

export type AuditEntity = 'plan' | 'review' | 'criterion_score' | 'action'

export type Change = { entity: AuditEntity; entityId: string } & FieldChange

export async function logChange(tx: Tx, change: Change): Promise<void> {
  await tx.insert(auditLog).values(change)
}

/** One audit row per changed field, in one insert. Nothing to log, no insert. */
export async function logChanges(tx: Tx, entity: AuditEntity, entityId: string, changes: FieldChange[]): Promise<void> {
  if (changes.length === 0) return
  await tx.insert(auditLog).values(changes.map((c) => ({ entity, entityId, ...c })))
}
