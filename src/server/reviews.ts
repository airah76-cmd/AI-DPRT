// Ticket 05: server functions to create a manual review and load one review
// for the Verify screen. The database work is in review-store.ts.
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { withDb } from '../db/client.ts'
import { UUID } from '../lib/score-rules'
import { createManualReviewIn, getReviewIn, type CreateManualReviewResult, type ReviewDetail } from './review-store'

export type { CreateManualReviewResult, ReviewDetail, VerifyScore } from './review-store'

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
