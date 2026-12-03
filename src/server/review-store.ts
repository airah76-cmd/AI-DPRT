// Ticket 05: database work behind the review and score server functions.
// Kept apart from src/server/reviews.ts and scores.ts so browser bundles, which
// import those files for their server functions, never pull in Drizzle tables.
// Also used directly by scripts/review-check.ts.
import '@tanstack/react-start/server-only'
import { and, desc, eq, inArray } from 'drizzle-orm'
import type { Db } from '../db/client.ts'
import { draftActionRows, draftScoreRows } from '../ai/draft-rows'
import type { GenerateReviewResult } from '../ai/gemini'
import { PROMPT_VERSION } from '../prompts/review-schema'
import { actions, criterionScores, plans, reviews } from '../db/schema.ts'
import { ALL_ITEMS, RUBRIC_VERSION } from '../rubric'
import { progressOf, type Progress } from '../lib/review-summary'
import { shownPolicy } from '../lib/result-view'
import { acceptedState, checkEdit, diffFinal, editedState, type EditInput, type FinalState } from '../lib/score-rules'
import { logChange, logChanges } from './audit'
import { reviewNumber } from './review-number'

// ---------- shapes sent to the browser ----------

/** One criterion_scores row as the Verify screen needs it. */
export type VerifyScore = {
  criterionId: string
  aiScore: number | null
  aiQuote: string
  aiLocation: string
  aiNote: string
  linkedAgency: string | null
  quoteCheck: 'found' | 'page-mismatch' | 'none'
  quoteCheckNote: string
  aiFlags: string[]
  finalScore: number | null
  finalIsNa: boolean
  finalNote: string
  status: 'pending' | 'accepted' | 'edited'
}

export type ReviewDetail = {
  review: {
    id: string
    /** "Review #2" of its plan. */
    number: number
    kind: 'ai' | 'manual'
    rubricVersion: string
    promptVersion: string | null
    createdAt: string
    /** See shownPolicy: the review's reference, otherwise the plan's until confirmed. */
    policyReference: string | null
    policyConfirmed: boolean
  }
  plan: { id: string; pbtName: string; title: string; year: number }
  /** In rubric order (1.1 … 8.x). */
  scores: VerifyScore[]
  progress: Progress
  /** Documents the officer listed plus those the AI found missing, without repeats. */
  missingDocuments: string[]
}

export type CreateManualReviewResult = { ok: true; reviewId: string; reused: boolean } | { ok: false; error: string }

export const verifyScoreColumns = {
  criterionId: criterionScores.criterionId,
  aiScore: criterionScores.aiScore,
  aiQuote: criterionScores.aiQuote,
  aiLocation: criterionScores.aiLocation,
  aiNote: criterionScores.aiNote,
  linkedAgency: criterionScores.linkedAgency,
  quoteCheck: criterionScores.quoteCheck,
  quoteCheckNote: criterionScores.quoteCheckNote,
  aiFlags: criterionScores.aiFlags,
  finalScore: criterionScores.finalScore,
  finalIsNa: criterionScores.finalIsNa,
  finalNote: criterionScores.finalNote,
  status: criterionScores.status,
}

const rubricOrder = new Map(ALL_ITEMS.map((item, i) => [item.id, i]))
const byRubric = (a: { criterionId: string }, b: { criterionId: string }) =>
  (rubricOrder.get(a.criterionId) ?? 999) - (rubricOrder.get(b.criterionId) ?? 999)

// ---------- work that takes a database handle (also used by scripts) ----------

/**
 * Opens the plan's unfinished manual review if there is one; otherwise creates
 * a manual review with all 28 items pending, and its audit row, in one transaction.
 */
export async function createManualReviewIn(db: Db, planId: string): Promise<CreateManualReviewResult> {
  const [plan] = await db.select({ id: plans.id }).from(plans).where(eq(plans.id, planId))
  if (!plan) return { ok: false, error: 'This plan no longer exists.' }

  const manual = await db
    .select({ id: reviews.id })
    .from(reviews)
    .where(and(eq(reviews.planId, planId), eq(reviews.kind, 'manual')))
    .orderBy(desc(reviews.createdAt), desc(reviews.id))
  if (manual.length > 0) {
    const rows = await db
      .select({ reviewId: criterionScores.reviewId, ...verifyScoreColumns })
      .from(criterionScores)
      .where(
        inArray(
          criterionScores.reviewId,
          manual.map((r) => r.id),
        ),
      )
    // Newest unfinished manual review first.
    const open = manual.find((r) => !progressOf(rows.filter((s) => s.reviewId === r.id)).complete)
    if (open) return { ok: true, reviewId: open.id, reused: true }
  }

  const reviewId = await db.transaction(async (tx) => {
    const [review] = await tx
      .insert(reviews)
      .values({ planId, kind: 'manual', rubricVersion: RUBRIC_VERSION })
      .returning({ id: reviews.id })
    // No AI score, quote or note, and no draft actions: the officer scores every item.
    await tx.insert(criterionScores).values(ALL_ITEMS.map((item) => ({ reviewId: review.id, criterionId: item.id })))
    await logChange(tx, { entity: 'review', entityId: review.id, field: 'created', oldValue: null, newValue: 'manual' })
    return review.id
  })
  return { ok: true, reviewId, reused: false }
}

/**
 * Saves one AI draft: the review, its 28 pending scores, its unconfirmed draft
 * actions and one audit row, all together or not at all. Every run is a new review.
 */
export function saveAiReviewIn(db: Db, plan: { id: string; planText: string }, result: GenerateReviewResult): Promise<string> {
  const { review: draft, model, rawReply } = result
  return db.transaction(async (tx) => {
    const [review] = await tx
      .insert(reviews)
      .values({
        planId: plan.id,
        kind: 'ai',
        rubricVersion: RUBRIC_VERSION,
        promptVersion: PROMPT_VERSION,
        modelName: model,
        documentsReviewed: draft.documents_reviewed.map((d) => ({
          title: d.title,
          ...(d.edition !== null && { edition: d.edition }),
          ...(d.pages !== null && { pages: String(d.pages) }),
        })),
        aiMissingDocuments: draft.missing_documents,
        aiPolicyReference: draft.policy_reference?.trim() || null,
        rawAiResponse: JSON.parse(rawReply),
      })
      .returning({ id: reviews.id })
    const reviewId = review.id
    await tx.insert(criterionScores).values(draftScoreRows(draft, plan.planText).map((row) => ({ reviewId, ...row })))
    const actionRows = draftActionRows(draft)
    if (actionRows.length > 0) await tx.insert(actions).values(actionRows.map((row) => ({ reviewId, ...row })))
    await logChange(tx, { entity: 'review', entityId: reviewId, field: 'created', oldValue: null, newValue: 'ai' })
    return reviewId
  })
}

export async function getReviewIn(db: Db, reviewId: string): Promise<ReviewDetail | null> {
  const [row] = await db
    .select({ review: reviews, plan: plans })
    .from(reviews)
    .innerJoin(plans, eq(plans.id, reviews.planId))
    .where(eq(reviews.id, reviewId))
  if (!row) return null
  const { review, plan } = row
  const scores = (await db.select(verifyScoreColumns).from(criterionScores).where(eq(criterionScores.reviewId, reviewId))).sort(byRubric)
  return {
    review: {
      id: review.id,
      number: await reviewNumber(db, plan.id, review.id),
      kind: review.kind,
      rubricVersion: review.rubricVersion,
      promptVersion: review.promptVersion,
      createdAt: review.createdAt.toISOString(),
      policyReference: shownPolicy(review, plan),
      policyConfirmed: review.policyConfirmed,
    },
    plan: { id: plan.id, pbtName: plan.pbtName, title: plan.title, year: plan.year },
    scores,
    progress: progressOf(scores),
    missingDocuments: [...new Set([...plan.missingDocuments, ...review.aiMissingDocuments])],
  }
}

export type SaveScoreResult = { ok: true; score: VerifyScore } | { ok: false; error: string }

type Key = { reviewId: string; criterionId: string }

/**
 * Locks the row, works out the new officer-owned values from the current row,
 * then saves them and their audit rows together. `decide` returns an error
 * message to refuse the change; nothing is written then.
 */
async function saveScore(
  db: Db,
  { reviewId, criterionId }: Key,
  decide: (row: VerifyScore & { kind: 'ai' | 'manual' }) => FinalState | { error: string },
): Promise<SaveScoreResult> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ id: criterionScores.id, kind: reviews.kind, ...verifyScoreColumns })
      .from(criterionScores)
      .innerJoin(reviews, eq(reviews.id, criterionScores.reviewId))
      .where(and(eq(criterionScores.reviewId, reviewId), eq(criterionScores.criterionId, criterionId)))
      .for('update', { of: criterionScores })
    if (!row) return { ok: false as const, error: 'This item could not be found. Reload the page.' }

    const next = decide(row)
    if ('error' in next) return { ok: false as const, error: next.error }

    const [saved] = await tx.update(criterionScores).set(next).where(eq(criterionScores.id, row.id)).returning(verifyScoreColumns)
    await logChanges(tx, 'criterion_score', row.id, diffFinal(row, next))
    return { ok: true as const, score: saved }
  })
}

export function acceptScoreIn(db: Db, key: Key): Promise<SaveScoreResult> {
  return saveScore(db, key, (row) =>
    row.kind === 'manual' ? { error: 'A manual review has no AI score to accept. Enter a score and note.' } : acceptedState(row.aiScore),
  )
}

export function editScoreIn(db: Db, input: EditInput): Promise<SaveScoreResult> {
  // Checked before touching the database, so an edit without a note is refused
  // by the server even if the browser's check is skipped.
  const checked = checkEdit(input.score, input.note)
  if (!checked.ok) return Promise.resolve({ ok: false, error: checked.error })
  return saveScore(db, input, () => editedState(input.score, checked.note))
}

