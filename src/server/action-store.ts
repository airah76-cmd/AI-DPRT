// Ticket 09: database work behind the action register. Kept apart from actions.ts
// for the same reason as review-store.ts; also used by scripts/action-check.ts.
import '@tanstack/react-start/server-only'
import { and, asc, eq } from 'drizzle-orm'
import type { Db } from '../db/client.ts'
import { actions, criterionScores, plans, reviews } from '../db/schema.ts'
import {
  MAX_ACTIONS,
  actionChangesSchema,
  actionDiff,
  actionErrors,
  checkAction,
  needsAction,
  newActionSchema,
  requiredErrors,
  sortOrderFor,
  uncoveredItems,
  type ActionCheck,
  type ActionErrors,
  type ActionFields,
  type RawActionChanges,
  type RawNewAction,
} from '../lib/action-rules'
import { verifiedScores } from '../lib/result-view'
import { progressOf, type Progress } from '../lib/review-summary'
import { logChange, logChanges, type Tx } from './audit'
import { reviewNumber } from './review-number'

export type RegisterAction = ActionFields & ActionCheck & { id: string; criteriaAddressed: string[]; confirmed: boolean }

export type ActionRegister = {
  review: { id: string; number: number; kind: 'ai' | 'manual' }
  plan: { id: string; pbtName: string; year: number }
  /** Not discarded, in register order. */
  actions: RegisterAction[]
  /** Items with a final score of 0–2 that no action addresses. */
  uncovered: string[]
  progress: Progress
}

export type SaveActionResult =
  | { ok: true; register: ActionRegister }
  /** `errors` go next to their fields; `message` is for the whole form. */
  | { ok: false; errors: ActionErrors; message: string }

const refused = (message: string, errors: ActionErrors = {}): SaveActionResult => ({ ok: false, errors, message })
const CHECK_FIELDS = 'Nothing was saved. Check the fields and try again.'
const GONE = 'This action could not be found. Reload the page.'
const DISCARDED = 'This action has been discarded. Reload the page.'

async function loadFinals(db: Db | Tx, reviewId: string) {
  const rows = await db
    .select({
      criterionId: criterionScores.criterionId,
      aiScore: criterionScores.aiScore,
      finalScore: criterionScores.finalScore,
      finalIsNa: criterionScores.finalIsNa,
      status: criterionScores.status,
    })
    .from(criterionScores)
    .where(eq(criterionScores.reviewId, reviewId))
  return { finals: verifiedScores(rows), progress: progressOf(rows) }
}

function keptActions(db: Db | Tx, reviewId: string) {
  return db
    .select()
    .from(actions)
    .where(and(eq(actions.reviewId, reviewId), eq(actions.discarded, false)))
    .orderBy(asc(actions.sortOrder), asc(actions.id))
}

export async function listActionsIn(db: Db | Tx, reviewId: string): Promise<ActionRegister | null> {
  const [row] = await db
    .select({ kind: reviews.kind, planId: plans.id, pbtName: plans.pbtName, year: plans.year })
    .from(reviews)
    .innerJoin(plans, eq(plans.id, reviews.planId))
    .where(eq(reviews.id, reviewId))
  if (!row) return null
  const { finals, progress } = await loadFinals(db, reviewId)
  const kept = await keptActions(db, reviewId)
  return {
    review: { id: reviewId, number: await reviewNumber(db, row.planId, reviewId), kind: row.kind },
    plan: { id: row.planId, pbtName: row.pbtName, year: row.year },
    actions: kept.map((a) => ({
      id: a.id,
      criteriaAddressed: a.criteriaAddressed,
      description: a.description,
      owner: a.owner,
      deadline: a.deadline,
      resources: a.resources,
      indicator: a.indicator,
      status: a.status,
      confirmed: a.confirmed,
      ...checkAction(a.criteriaAddressed, finals),
    })),
    uncovered: uncoveredItems(kept, finals),
    progress,
  }
}

/** Read in the saving transaction: the screen gets exactly what was saved. */
async function saved(tx: Tx, reviewId: string): Promise<SaveActionResult> {
  const register = await listActionsIn(tx, reviewId)
  if (!register) throw new Error('Review not found after saving an action.')
  return { ok: true, register }
}

/** An officer-written action. It has every required field, so it starts as confirmed. */
export async function addActionIn(db: Db, reviewId: string, input: RawNewAction): Promise<SaveActionResult> {
  const parsed = newActionSchema.safeParse(input)
  if (!parsed.success) return refused(CHECK_FIELDS, actionErrors(parsed.error))
  const missing = requiredErrors(parsed.data)
  if (Object.keys(missing).length > 0) return refused(CHECK_FIELDS, missing)
  const { criteriaAddressed } = parsed.data

  return db.transaction(async (tx) => {
    // The lock makes two officers adding the 10th action at once wait for each other.
    const [review] = await tx.select({ id: reviews.id }).from(reviews).where(eq(reviews.id, reviewId)).for('update')
    if (!review) return refused('This review could not be found. Reload the page.')
    const kept = await keptActions(tx, reviewId)
    if (kept.length >= MAX_ACTIONS) return refused(`This review already has ${MAX_ACTIONS} actions. Discard one before adding another.`)
    const { finals } = await loadFinals(tx, reviewId)
    const notLow = criteriaAddressed.filter((id) => !needsAction(finals[id]))
    if (notLow.length > 0) {
      return refused(CHECK_FIELDS, { criteriaAddressed: `No verified score of 0–2: ${notLow.join(', ')}. Reload the page.` })
    }
    const sortOrder = sortOrderFor(
      criteriaAddressed,
      finals,
      kept.map((a) => a.sortOrder),
    )
    const [action] = await tx
      .insert(actions)
      .values({ ...parsed.data, reviewId, confirmed: true, sortOrder })
      .returning({ id: actions.id })
    // The starting values, so later changes can be followed back to them.
    await logChange(tx, { entity: 'action', entityId: action.id, field: 'created', oldValue: null, newValue: JSON.stringify(parsed.data) })
    return saved(tx, reviewId)
  })
}

/** Saves the changed fields and one audit row for each, together or not at all. */
export async function updateActionIn(db: Db, id: string, changes: RawActionChanges): Promise<SaveActionResult> {
  const parsed = actionChangesSchema.safeParse(changes)
  if (!parsed.success) return refused(CHECK_FIELDS, actionErrors(parsed.error))
  return db.transaction(async (tx) => {
    const [action] = await tx.select().from(actions).where(eq(actions.id, id)).for('update')
    if (!action) return refused(GONE)
    if (action.discarded) return refused(DISCARDED)
    const { set, log } = actionDiff(action, parsed.data)
    const next = { ...action, ...set }
    // A confirmed action can never be left without its required fields.
    const missing = next.confirmed ? requiredErrors(next) : {}
    if (Object.keys(missing).length > 0) return refused(CHECK_FIELDS, missing)
    if (log.length > 0) {
      await tx.update(actions).set(set).where(eq(actions.id, id))
      await logChanges(tx, 'action', id, log)
    }
    return saved(tx, action.reviewId)
  })
}

/** Marks the action discarded. The row is never deleted (BRIEF.md §9.4). */
export function discardActionIn(db: Db, id: string): Promise<SaveActionResult> {
  return db.transaction(async (tx) => {
    const [action] = await tx.select({ reviewId: actions.reviewId, discarded: actions.discarded }).from(actions).where(eq(actions.id, id)).for('update')
    if (!action) return refused(GONE)
    if (!action.discarded) {
      await tx.update(actions).set({ discarded: true }).where(eq(actions.id, id))
      await logChange(tx, { entity: 'action', entityId: id, field: 'discarded', oldValue: 'false', newValue: 'true' })
    }
    return saved(tx, action.reviewId)
  })
}
