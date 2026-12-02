// Ticket 05: server functions to accept or edit one criterion score. Each save
// updates the row and writes one audit_log row per changed field in the same
// transaction (see review-store.ts). There is deliberately no "accept all".
import { createServerFn } from '@tanstack/react-start'
import { withDb } from '../db/client.ts'
import { editInputSchema, scoreKeySchema } from '../lib/score-rules'
import { acceptScoreIn, editScoreIn } from './review-store'

export type { SaveScoreResult } from './review-store'

/** Verify screen → "Accept". AI reviews only. */
export const acceptScore = createServerFn({ method: 'POST' })
  .validator(scoreKeySchema)
  .handler(({ data }) => withDb((db) => acceptScoreIn(db, data)))

/** Verify screen → "Save change" / manual score. A note is required; for N/A it is the reason. */
export const editScore = createServerFn({ method: 'POST' })
  .validator(editInputSchema)
  .handler(({ data }) => withDb((db) => editScoreIn(db, data)))
