// Ticket 11: which plan fields an edit really changes, and the audit entries
// they produce. Pure functions, used by the Edit plan form (to send only what
// the officer changed) and by the server (to log it).
import type { NewPlan } from './plan-schema'
import type { FieldChange } from './score-rules'

export type PlanFields = NewPlan
export type PlanChanges = Partial<PlanFields>

const COLUMN: Record<keyof PlanFields, string> = {
  pbtName: 'pbt_name',
  title: 'title',
  year: 'year',
  planText: 'plan_text',
  missingDocuments: 'missing_documents',
}
const FIELDS = Object.keys(COLUMN) as (keyof PlanFields)[]

const asText = (v: PlanFields[keyof PlanFields]): string => (Array.isArray(v) ? JSON.stringify(v) : String(v))

// A browser text box turns CRLF into LF and the form trims the ends. Neither is an edit.
const comparable = (v: PlanFields[keyof PlanFields]): string => asText(v).replace(/\r\n?/g, '\n').trim()

/** The fields in `next` whose value differs from `before`, as column values and as audit entries. */
export function planChanges(before: PlanFields, next: PlanChanges): { set: PlanChanges; log: FieldChange[] } {
  const changed = FIELDS.filter((f) => next[f] !== undefined && comparable(next[f]) !== comparable(before[f]))
  return {
    set: Object.fromEntries(changed.map((f) => [f, next[f]])) as PlanChanges,
    // Full old and new values: existing reviews quote the old plan text, and the log is the only copy.
    log: changed.map((f) => ({ field: COLUMN[f], oldValue: asText(before[f]), newValue: asText(next[f]!) })),
  }
}
