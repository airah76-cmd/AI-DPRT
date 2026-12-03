// Ticket 04: plan server functions. These run only on the server; the browser
// calls them over HTTP and never sees DATABASE_URL.
import { createServerFn } from '@tanstack/react-start'
import { and, asc, desc, eq, inArray, ne } from 'drizzle-orm'
import { z } from 'zod'
import { withDb, type Db } from '../db/client.ts'
import { actions, criterionScores, plans, reviews } from '../db/schema.ts'
import { fieldErrors, newPlanSchema, type NewPlanInput, type PlanChangesInput, type PlanFieldErrors } from '../lib/plan-schema'
import {
  aiScoreDifferences,
  progressOf,
  resultOf,
  type Progress,
  type ReviewResult,
  type ScoreRowLite,
} from '../lib/review-summary'
import { PROMPT_VERSION } from '../prompts/review-schema'
import { logChange } from './audit'
import { updatePlanIn, type UpdatePlanResult } from './plan-store'

export type { UpdatePlanResult } from './plan-store'

// ---------- shapes sent to the browser ----------

export type ReviewSummary = {
  id: string
  kind: 'ai' | 'manual'
  rubricVersion: string
  promptVersion: string | null
  createdAt: string
  progress: Progress
  result: ReviewResult | null
}

export type PlanListItem = {
  id: string
  pbtName: string
  title: string
  year: number
  latestReview: ReviewSummary | null
}

export type PlansOverview = {
  plans: PlanListItem[]
  counts: { plans: number; awaitingVerification: number; openActions: number }
}

export type PlanDetail = {
  plan: {
    id: string
    pbtName: string
    title: string
    year: number
    planText: string
    missingDocuments: string[]
    createdAt: string
  }
  /** Newest first. */
  reviews: ReviewSummary[]
  /** AI scores that differ between the two latest AI runs; null with fewer than two AI runs. */
  repeatRunDiff: number | null
  /** GEMINI_MODEL on the server; null when it is not set. */
  aiModel: string | null
  promptVersion: string
}

export type CreatePlanResult = { ok: true; planId: string } | { ok: false; errors: PlanFieldErrors }

// ---------- helpers ----------

type ReviewRowLite = Pick<typeof reviews.$inferSelect, 'id' | 'planId' | 'kind' | 'rubricVersion' | 'promptVersion' | 'createdAt'>

const reviewColumns = {
  id: reviews.id,
  planId: reviews.planId,
  kind: reviews.kind,
  rubricVersion: reviews.rubricVersion,
  promptVersion: reviews.promptVersion,
  createdAt: reviews.createdAt,
}

/** Score rows for the given reviews, grouped by review id. */
async function scoresByReview(db: Db, reviewIds: string[]): Promise<Map<string, ScoreRowLite[]>> {
  const out = new Map<string, ScoreRowLite[]>(reviewIds.map((id) => [id, []]))
  if (reviewIds.length === 0) return out
  const rows = await db
    .select({
      reviewId: criterionScores.reviewId,
      criterionId: criterionScores.criterionId,
      aiScore: criterionScores.aiScore,
      finalScore: criterionScores.finalScore,
      finalIsNa: criterionScores.finalIsNa,
      status: criterionScores.status,
    })
    .from(criterionScores)
    .where(inArray(criterionScores.reviewId, reviewIds))
  for (const { reviewId, ...row } of rows) out.get(reviewId)?.push(row)
  return out
}

function summarise(review: ReviewRowLite, scores: ScoreRowLite[]): ReviewSummary {
  return {
    id: review.id,
    kind: review.kind,
    rubricVersion: review.rubricVersion,
    promptVersion: review.promptVersion,
    createdAt: review.createdAt.toISOString(),
    progress: progressOf(scores),
    result: resultOf(scores),
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// ---------- server functions ----------

/** Plans screen: every plan with its latest review, plus the three counts. */
export const listPlans = createServerFn({ method: 'GET' }).handler(
  (): Promise<PlansOverview> =>
    withDb(async (db) => {
      const planRows = await db
        .select({ id: plans.id, pbtName: plans.pbtName, title: plans.title, year: plans.year })
        .from(plans)
        .orderBy(asc(plans.createdAt))
      // Newest first, so the first review seen for a plan is its latest.
      const reviewRows = await db.select(reviewColumns).from(reviews).orderBy(desc(reviews.createdAt), desc(reviews.id))
      const scores = await scoresByReview(
        db,
        reviewRows.map((r) => r.id),
      )
      // Discarded AI drafts are not open actions.
      const openActions = await db.$count(actions, and(ne(actions.status, 'Done'), eq(actions.discarded, false)))

      const latestByPlan = new Map<string, ReviewSummary>()
      let awaitingVerification = 0
      for (const review of reviewRows) {
        const summary = summarise(review, scores.get(review.id) ?? [])
        if (!summary.progress.complete) awaitingVerification++
        if (!latestByPlan.has(review.planId)) latestByPlan.set(review.planId, summary)
      }

      return {
        plans: planRows.map((p) => ({ ...p, latestReview: latestByPlan.get(p.id) ?? null })),
        counts: { plans: planRows.length, awaitingVerification, openActions },
      }
    }),
)

/** New plan screen. Invalid input comes back as field messages, not an exception. */
export const createPlan = createServerFn({ method: 'POST' })
  .validator((input: NewPlanInput) => input)
  .handler(async ({ data }): Promise<CreatePlanResult> => {
    // Checked again here: the browser's checks can be skipped by anyone calling the endpoint.
    const parsed = newPlanSchema.safeParse(data)
    if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) }
    const { pbtName, title, year, planText, missingDocuments } = parsed.data
    // The plan and its audit row are saved together, or not at all.
    const planId = await withDb((db) =>
      db.transaction(async (tx) => {
        const [row] = await tx.insert(plans).values({ pbtName, title, year, planText, missingDocuments }).returning({ id: plans.id })
        await logChange(tx, { entity: 'plan', entityId: row.id, field: 'created', oldValue: null, newValue: `${pbtName} ${year}` })
        return row.id
      }),
    )
    return { ok: true, planId }
  })

/** Edit plan details. Only the fields sent are changed; each change is logged. */
export const updatePlan = createServerFn({ method: 'POST' })
  .validator((input: { planId: string; changes: PlanChangesInput }) => input)
  .handler(({ data }): Promise<UpdatePlanResult> => withDb((db) => updatePlanIn(db, String(data.planId), data.changes)))

/** Plan detail screen. Returns null when there is no plan with this id. */
export const getPlan = createServerFn({ method: 'GET' })
  .validator(z.object({ planId: z.string().max(100) }))
  .handler(async ({ data }): Promise<PlanDetail | null> => {
    // Not a UUID: no such plan (and Postgres would reject it as invalid input).
    if (!UUID.test(data.planId)) return null
    return withDb(async (db) => {
      const [plan] = await db.select().from(plans).where(eq(plans.id, data.planId))
      if (!plan) return null
      const reviewRows = await db
        .select(reviewColumns)
        .from(reviews)
        .where(eq(reviews.planId, plan.id))
        .orderBy(desc(reviews.createdAt), desc(reviews.id))
      const scores = await scoresByReview(
        db,
        reviewRows.map((r) => r.id),
      )
      const aiRuns = reviewRows.filter((r) => r.kind === 'ai')
      return {
        aiModel: process.env.GEMINI_MODEL?.trim() || null,
        promptVersion: PROMPT_VERSION,
        plan: {
          id: plan.id,
          pbtName: plan.pbtName,
          title: plan.title,
          year: plan.year,
          planText: plan.planText,
          missingDocuments: plan.missingDocuments,
          createdAt: plan.createdAt.toISOString(),
        },
        reviews: reviewRows.map((r) => summarise(r, scores.get(r.id) ?? [])),
        repeatRunDiff:
          aiRuns.length >= 2 ? aiScoreDifferences(scores.get(aiRuns[0].id) ?? [], scores.get(aiRuns[1].id) ?? []) : null,
      }
    })
  })
