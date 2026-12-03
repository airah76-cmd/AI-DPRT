// Ticket 08: server functions for the Result screen. The database work is in result-store.ts.
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { withDb } from '../db/client.ts'
import { UUID } from '../lib/score-rules'
import { confirmPolicyIn, correctPolicyIn, getResultIn, type ResultDetail, type SavePolicyResult } from './result-store'

export type { PolicyState, ResultDetail, SavePolicyResult } from './result-store'

/** Returns null when there is no review with this id. POST because a complete review's score is saved here. */
export const getResult = createServerFn({ method: 'POST' })
  .validator(z.object({ reviewId: z.string().max(100) }))
  .handler(async ({ data }): Promise<ResultDetail | null> => {
    if (!UUID.test(data.reviewId)) return null
    return withDb((db) => getResultIn(db, data.reviewId))
  })

/** Result screen → "Confirm". */
export const confirmPolicy = createServerFn({ method: 'POST' })
  .validator(z.object({ reviewId: z.string().regex(UUID), shown: z.string().nullable() }))
  .handler(({ data }): Promise<SavePolicyResult> => withDb((db) => confirmPolicyIn(db, data.reviewId, data.shown)))

/** Result screen → "Correct it" → Save. */
export const correctPolicy = createServerFn({ method: 'POST' })
  .validator(z.object({ reviewId: z.string().regex(UUID), value: z.string().max(2000) }))
  .handler(({ data }): Promise<SavePolicyResult> => withDb((db) => correctPolicyIn(db, data.reviewId, data.value)))
