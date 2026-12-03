// Tickets 05 and 07: server functions to create a manual review, run an AI review
// and load one review for the Verify screen. The database work is in review-store.ts.
import { createServerFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { GeminiReviewError, reviewPlanWithGemini } from '../ai/gemini'
import { REVIEW_V1_SYSTEM_PROMPT } from '../ai/review-prompt'
import { withDb } from '../db/client.ts'
import { plans } from '../db/schema.ts'
import { UUID } from '../lib/score-rules'
import { createManualReviewIn, getReviewIn, saveAiReviewIn, type CreateManualReviewResult, type ReviewDetail } from './review-store'

export type { CreateManualReviewResult, ReviewDetail, VerifyScore } from './review-store'

// ---------- server functions ----------

/** Plan detail → "Score manually". */
export const createManualReview = createServerFn({ method: 'POST' })
  .validator(z.object({ planId: z.string().max(100) }))
  .handler(async ({ data }): Promise<CreateManualReviewResult> => {
    if (!UUID.test(data.planId)) return { ok: false, error: 'This plan no longer exists.' }
    return withDb((db) => createManualReviewIn(db, data.planId))
  })

export type RunAiReviewResult = { ok: true; reviewId: string } | { ok: false; error: string }

/** Plan detail → "Run AI review". Nothing is saved unless the whole draft is usable. */
export const runAiReview = createServerFn({ method: 'POST' })
  .validator(z.object({ planId: z.string().max(100) }))
  .handler(async ({ data }): Promise<RunAiReviewResult> => {
    const gone = { ok: false as const, error: 'This plan no longer exists.' }
    if (!UUID.test(data.planId)) return gone
    try {
      const [plan] = await withDb((db) => db.select({ id: plans.id, planText: plans.planText }).from(plans).where(eq(plans.id, data.planId)))
      if (!plan) return gone
      // No database connection is held open while Gemini works.
      const result = await reviewPlanWithGemini(plan.planText, REVIEW_V1_SYSTEM_PROMPT)
      return { ok: true, reviewId: await withDb((db) => saveAiReviewIn(db, plan, result)) }
    } catch (e) {
      if (e instanceof GeminiReviewError) return { ok: false, error: e.message }
      console.error('runAiReview failed:', e instanceof Error ? e.message.split('\n')[0].slice(0, 300) : 'unknown error')
      return { ok: false, error: 'Something went wrong and the review was not saved. Please try again.' }
    }
  })

/** Verify screen. Returns null when there is no review with this id. */
export const getReview = createServerFn({ method: 'GET' })
  .validator(z.object({ reviewId: z.string().max(100) }))
  .handler(async ({ data }): Promise<ReviewDetail | null> => {
    if (!UUID.test(data.reviewId)) return null
    return withDb((db) => getReviewIn(db, data.reviewId))
  })
