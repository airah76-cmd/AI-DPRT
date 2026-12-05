// Ticket 08: database work behind the Result screen. Kept apart from results.ts
// for the same reason as review-store.ts; also used by scripts/result-check.ts.
import '@tanstack/react-start/server-only'
import { eq } from 'drizzle-orm'
import type { Db } from '../db/client.ts'
import { criterionScores, plans, reviews } from '../db/schema.ts'
import {
  checkPolicy,
  evidenceOf,
  missingDocumentsOf,
  resultToSave,
  resultView,
  shownPolicy,
  whoDecided,
  type GapEvidence,
  type MissingDocument,
  type ResultView,
  type WhoDecided,
} from '../lib/result-view'
import type { FieldChange } from '../lib/score-rules'
import { logChanges, type Tx } from './audit'
import { reviewNumber } from './review-number'

export type PolicyState = { reference: string | null; location: string | null; confirmed: boolean }

export type ResultDetail = {
  review: { id: string; number: number; kind: 'ai' | 'manual'; rubricVersion: string; promptVersion: string | null }
  plan: { id: string; pbtName: string; title: string; year: number }
  result: ResultView
  missingDocuments: MissingDocument[]
  policy: PolicyState
  /** The AI's quote and location for each critical item (ticket 14). */
  evidence: Record<string, GapEvidence>
  decided: WhoDecided
}

export type SavePolicyResult = { ok: true; policy: PolicyState } | { ok: false; error: string }

async function loadScores(db: Db | Tx, reviewId: string) {
  return db
    .select({
      criterionId: criterionScores.criterionId,
      aiScore: criterionScores.aiScore,
      finalScore: criterionScores.finalScore,
      finalIsNa: criterionScores.finalIsNa,
      status: criterionScores.status,
      linkedAgency: criterionScores.linkedAgency,
      aiQuote: criterionScores.aiQuote,
      aiLocation: criterionScores.aiLocation,
      quoteCheck: criterionScores.quoteCheck,
      quoteCheckNote: criterionScores.quoteCheckNote,
    })
    .from(criterionScores)
    .where(eq(criterionScores.reviewId, reviewId))
}

const text = (v: string | number | boolean | null): string | null => (v === null ? null : String(v))

/** Audit entries for the fields whose value changes. */
function changed(fields: [field: string, before: string | number | boolean | null, after: string | number | boolean | null][]): FieldChange[] {
  return fields.filter(([, before, after]) => before !== after).map(([field, before, after]) => ({ field, oldValue: text(before), newValue: text(after) }))
}

/** Saves overall_score and rating of a complete review, with audit rows, only if they changed. */
async function saveResult(db: Db, reviewId: string): Promise<ResultView> {
  return db.transaction(async (tx) => {
    // The lock makes two screens opening at once save (and log) the change once.
    const [current] = await tx
      .select({ overallScore: reviews.overallScore, rating: reviews.rating })
      .from(reviews)
      .where(eq(reviews.id, reviewId))
      .for('update')
    const view = resultView(await loadScores(tx, reviewId))
    const next = resultToSave(view)
    if (!current || !next) return view
    const changes = changed([
      ['overall_score', current.overallScore, next.overallScore],
      ['rating', current.rating, next.rating],
    ])
    if (changes.length > 0) {
      await tx.update(reviews).set(next).where(eq(reviews.id, reviewId))
      await logChanges(tx, 'review', reviewId, changes)
    }
    return view
  })
}

/**
 * The Result screen's data, always recalculated from the final scores. The saved
 * overall_score and rating are written only once all items are verified.
 */
export async function getResultIn(db: Db, reviewId: string): Promise<ResultDetail | null> {
  const [row] = await db.select({ review: reviews, plan: plans }).from(reviews).innerJoin(plans, eq(plans.id, reviews.planId)).where(eq(reviews.id, reviewId))
  if (!row) return null
  const { review, plan } = row
  const rows = await loadScores(db, reviewId)
  let result = resultView(rows)
  const toSave = resultToSave(result)
  if (toSave && (toSave.overallScore !== review.overallScore || toSave.rating !== review.rating)) result = await saveResult(db, reviewId)
  const reference = shownPolicy(review, plan)
  return {
    review: { id: review.id, number: await reviewNumber(db, plan.id, review.id), kind: review.kind, rubricVersion: review.rubricVersion, promptVersion: review.promptVersion },
    plan: { id: plan.id, pbtName: plan.pbtName, title: plan.title, year: plan.year },
    result,
    missingDocuments: missingDocumentsOf(plan.missingDocuments, review.aiMissingDocuments),
    policy: { reference, location: review.policyReferenceLocation, confirmed: review.policyConfirmed },
    evidence: evidenceOf(rows),
    decided: whoDecided(review.kind, rows),
  }
}

/**
 * Locks the review and plan, lets `decide` choose the reference from what the
 * officer is shown, then saves the review, the plan and their audit rows together.
 */
async function savePolicy(
  db: Db,
  reviewId: string,
  decide: (shown: string | null) => { reference: string | null } | { error: string },
): Promise<SavePolicyResult> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ review: reviews, plan: plans })
      .from(reviews)
      .innerJoin(plans, eq(plans.id, reviews.planId))
      .where(eq(reviews.id, reviewId))
      .for('update')
    if (!row) return { ok: false as const, error: 'This review could not be found. Reload the page.' }
    const { review, plan } = row
    const shown = shownPolicy(review, plan)
    const decided = decide(shown)
    if ('error' in decided) return { ok: false as const, error: decided.error }
    const { reference } = decided
    // The location says where the old value was cited, so a corrected value drops it.
    const location = reference === shown ? review.policyReferenceLocation : null
    const reviewChanges = changed([
      ['ai_policy_reference', review.aiPolicyReference, reference],
      ['policy_reference_location', review.policyReferenceLocation, location],
      ['policy_confirmed', review.policyConfirmed, true],
    ])
    if (reviewChanges.length > 0) {
      await tx.update(reviews).set({ aiPolicyReference: reference, policyReferenceLocation: location, policyConfirmed: true }).where(eq(reviews.id, reviewId))
      await logChanges(tx, 'review', reviewId, reviewChanges)
    }
    // Confirming "None found" never clears a reference the plan already has.
    if (reviewChanges.length > 0 && reference !== null && reference !== plan.policyReference) {
      await tx.update(plans).set({ policyReference: reference }).where(eq(plans.id, plan.id))
      await logChanges(tx, 'plan', plan.id, changed([['policy_reference', plan.policyReference, reference]]))
    }
    return { ok: true as const, policy: { reference, location, confirmed: true } }
  })
}

/** `shown` is the value the officer saw; a value changed elsewhere since then is not confirmed unseen. */
export function confirmPolicyIn(db: Db, reviewId: string, shown: string | null): Promise<SavePolicyResult> {
  return savePolicy(db, reviewId, (current) =>
    current === shown ? { reference: current } : { error: 'The policy reference has changed since you opened this page. Reload and check it.' },
  )
}

/** A correction counts as confirmed (plan owner, 3 Dec 2026). */
export function correctPolicyIn(db: Db, reviewId: string, value: string): Promise<SavePolicyResult> {
  const checked = checkPolicy(value)
  if (!checked.ok) return Promise.resolve({ ok: false, error: checked.error })
  return savePolicy(db, reviewId, () => ({ reference: checked.value }))
}
