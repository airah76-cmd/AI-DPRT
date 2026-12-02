// Ticket 05: create a manual review, and load one review for the Verify screen.
import { createServerFn } from '@tanstack/react-start'
import { and, desc, eq, inArray } from 'drizzle-orm'
import { z } from 'zod'
import { withDb, type Db } from '../db/client.ts'
import { criterionScores, plans, reviews } from '../db/schema.ts'
import { ALL_ITEMS, RUBRIC_VERSION } from '../rubric'
import { progressOf, type Progress } from '../lib/review-summary'
import { UUID } from '../lib/score-rules'
import { logChange } from './audit'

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
    kind: 'ai' | 'manual'
    rubricVersion: string
    promptVersion: string | null
    createdAt: string
    /** The AI's policy reference if it found one, otherwise the plan's. */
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
      kind: review.kind,
      rubricVersion: review.rubricVersion,
      promptVersion: review.promptVersion,
      createdAt: review.createdAt.toISOString(),
      policyReference: review.aiPolicyReference ?? plan.policyReference,
      policyConfirmed: review.policyConfirmed,
    },
    plan: { id: plan.id, pbtName: plan.pbtName, title: plan.title, year: plan.year },
    scores,
    progress: progressOf(scores),
    missingDocuments: [...new Set([...plan.missingDocuments, ...review.aiMissingDocuments])],
  }
}

// ---------- server functions ----------

/** Plan detail → "Score manually". */
export const createManualReview = createServerFn({ method: 'POST' })
  .validator(z.object({ planId: z.string().max(100) }))
  .handler(async ({ data }): Promise<CreateManualReviewResult> => {
    if (!UUID.test(data.planId)) return { ok: false, error: 'This plan no longer exists.' }
    return withDb((db) => createManualReviewIn(db, data.planId))
  })

/** Verify screen. Returns null when there is no review with this id. */
export const getReview = createServerFn({ method: 'GET' })
  .validator(z.object({ reviewId: z.string().max(100) }))
  .handler(async ({ data }): Promise<ReviewDetail | null> => {
    if (!UUID.test(data.reviewId)) return null
    return withDb((db) => getReviewIn(db, data.reviewId))
  })
