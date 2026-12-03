// Ticket 09: the rules for the action register. Pure functions (no database),
// shared by the Actions screen and the server so both give the same messages.
import { z } from 'zod'
import { ALL_ITEMS } from '../rubric'
import { calculate, type Score } from '../scoring'
import { UUID, type FieldChange } from './score-rules'

export const MAX_ACTIONS = 10
export const ACTION_STATUSES = ['Not started', 'In progress', 'Done'] as const
export type ActionStatus = (typeof ACTION_STATUSES)[number]

export const ACTION_LIMITS = { description: 2000, owner: 300, resources: 1000, indicator: 1000 } as const

/** The fields the officer fills in. */
export type ActionFields = {
  description: string
  owner: string
  /** 'YYYY-MM-DD', or null when not set. */
  deadline: string | null
  resources: string
  indicator: string
  status: ActionStatus
}
export type ActionErrors = Partial<Record<keyof ActionFields | 'criteriaAddressed', string>>

const short = (max: number) => z.string().trim().max(max, `Keep this to ${max} characters or fewer.`)

export const actionFieldsSchema = z.object({
  description: short(ACTION_LIMITS.description),
  owner: short(ACTION_LIMITS.owner),
  deadline: z.iso.date('Enter a real date.').nullable(),
  resources: short(ACTION_LIMITS.resources),
  indicator: short(ACTION_LIMITS.indicator),
  status: z.enum(ACTION_STATUSES),
})

/** `confirmed` can only be set to true: there is no going back to an AI draft. */
export const actionChangesSchema = actionFieldsSchema.partial().extend({ confirmed: z.literal(true).optional() })

const RUBRIC_IDS = new Set(ALL_ITEMS.map((i) => i.id))
const rubricOrder = new Map(ALL_ITEMS.map((i, n) => [i.id, n]))

export const newActionSchema = actionFieldsSchema.extend({
  criteriaAddressed: z
    .array(z.string().refine((id) => RUBRIC_IDS.has(id), 'Unknown rubric item.'))
    .min(1, 'Choose at least one item.')
    .transform((ids) => [...new Set(ids)].sort((a, b) => rubricOrder.get(a)! - rubricOrder.get(b)!)),
})

// What the endpoints accept before the rules above run: sizes are bounded here,
// and the rules then answer with a message for each field.
const rawFields = {
  description: z.string().max(20_000),
  owner: z.string().max(20_000),
  deadline: z.string().max(40).nullable(),
  resources: z.string().max(20_000),
  indicator: z.string().max(20_000),
  status: z.string().max(40),
}
export const addActionInput = z.object({
  reviewId: z.string().regex(UUID),
  input: z.object({ ...rawFields, criteriaAddressed: z.array(z.string().max(20)).max(100) }),
})
export const updateActionInput = z.object({
  id: z.string().regex(UUID),
  changes: z.object({ ...rawFields, confirmed: z.literal(true) }).partial(),
})
export type RawActionChanges = z.output<typeof updateActionInput>['changes']
export type RawNewAction = z.output<typeof addActionInput>['input']

/** First message for each field, ready to show next to that field. */
export function actionErrors(error: z.ZodError): ActionErrors {
  const out: ActionErrors = {}
  for (const issue of error.issues) {
    const field = issue.path[0] as keyof ActionErrors | undefined
    if (field && !out[field]) out[field] = issue.message
  }
  return out
}

/** The AI's placeholder owner, however it is capitalised. */
export const isPlaceholderOwner = (owner: string) => /^to be confirmed by pbt\.?$/i.test(owner.trim())

/** What a confirmed (or officer-written) action must have. Empty when it has everything. */
export function requiredErrors(a: Pick<ActionFields, 'description' | 'owner' | 'deadline' | 'indicator'>): ActionErrors {
  const errors: ActionErrors = {}
  if (!a.description.trim()) errors.description = 'Describe the action.'
  if (!a.owner.trim() || isPlaceholderOwner(a.owner)) errors.owner = 'Name the owner (department or post).'
  if (!a.deadline) errors.deadline = 'Set a deadline.'
  if (!a.indicator.trim()) errors.indicator = 'Add an indicator.'
  return errors
}

// ---------- changes and their audit entries ----------

export type ActionState = ActionFields & { confirmed: boolean }
type Value = ActionState[keyof ActionState]

// Field names are also the column names in `actions`.
const FIELDS: (keyof ActionState)[] = ['description', 'owner', 'deadline', 'resources', 'indicator', 'status', 'confirmed']

// A browser text box turns CRLF into LF and the server trims the ends. Neither is an edit.
const comparable = (v: Value) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim() : v)
const asText = (v: Value) => (v === null ? null : String(v))

/** The fields that really change, as column values and as one audit entry each. */
export function actionDiff(before: ActionState, next: Partial<ActionState>): { set: Partial<ActionState>; log: FieldChange[] } {
  const changed = FIELDS.filter((f) => next[f] !== undefined && comparable(next[f]) !== comparable(before[f]))
  return {
    set: Object.fromEntries(changed.map((f) => [f, next[f]])) as Partial<ActionState>,
    log: changed.map((f) => ({ field: f, oldValue: asText(before[f]), newValue: asText(next[f]!) })),
  }
}

// ---------- how the register compares with the final scores ----------
// `finals` holds verified items only (result-view.ts verifiedScores): a pending
// item is not in it, and null means N/A.

export type ActionCheck = {
  /** Critical gaps among the addressed items. `pending` = not verified yet, so not known. */
  criticalGaps: { code: string; pending: boolean }[]
  /** Addressed items whose final score is now 3 or more. */
  raisedItems: string[]
}

export function checkAction(criteria: string[], finals: Record<string, Score>): ActionCheck {
  const gaps = new Set(calculate(finals).criticalGaps.map((g) => g.id))
  return {
    criticalGaps: ALL_ITEMS.filter((i) => i.criticalGap && criteria.includes(i.id) && (gaps.has(i.id) || !(i.id in finals)))
      .map((i) => ({ code: i.criticalGap!, pending: !gaps.has(i.id) }))
      .sort((a, b) => a.code.localeCompare(b.code)),
    raisedItems: criteria.filter((id) => (finals[id] ?? 0) >= 3),
  }
}

/** A verified final score of 0–2 means the item needs an action. */
export const needsAction = (score: Score | undefined) => typeof score === 'number' && score <= 2

/** Items with a final score of 0–2 that none of these actions addresses, in rubric order. */
export function uncoveredItems(actions: { criteriaAddressed: string[] }[], finals: Record<string, Score>): string[] {
  const covered = new Set(actions.flatMap((a) => a.criteriaAddressed))
  return ALL_ITEMS.filter((i) => needsAction(finals[i.id]) && !covered.has(i.id)).map((i) => i.id)
}

/** Where an officer-written action goes: first if it covers a critical gap, otherwise last. */
export function sortOrderFor(criteria: string[], finals: Record<string, Score>, existing: number[]): number {
  if (existing.length === 0) return 0
  const critical = checkAction(criteria, finals).criticalGaps.some((g) => !g.pending)
  return critical ? Math.min(...existing) - 1 : Math.max(...existing) + 1
}
