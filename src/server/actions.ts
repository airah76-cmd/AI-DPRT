// Ticket 09: server functions for the action register. The database work is in action-store.ts.
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { withDb } from '../db/client.ts'
import { addActionInput, updateActionInput } from '../lib/action-rules'
import { UUID } from '../lib/score-rules'
import { addActionIn, discardActionIn, listActionsIn, updateActionIn, type ActionRegister, type SaveActionResult } from './action-store'

export type { ActionRegister, RegisterAction, SaveActionResult } from './action-store'

/** Actions screen. Returns null when there is no review with this id. */
export const listActions = createServerFn({ method: 'GET' })
  .validator(z.object({ reviewId: z.string().max(100) }))
  .handler(async ({ data }): Promise<ActionRegister | null> => {
    if (!UUID.test(data.reviewId)) return null
    return withDb((db) => listActionsIn(db, data.reviewId))
  })

/** "Add action": an officer-written action, at most 10 that are not discarded. */
export const addAction = createServerFn({ method: 'POST' })
  .validator(addActionInput)
  .handler(({ data }): Promise<SaveActionResult> => withDb((db) => addActionIn(db, data.reviewId, data.input)))

/** "Confirm action" / "Save changes". */
export const updateAction = createServerFn({ method: 'POST' })
  .validator(updateActionInput)
  .handler(({ data }): Promise<SaveActionResult> => withDb((db) => updateActionIn(db, data.id, data.changes)))

/** "Discard". The row stays in the database. */
export const discardAction = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.string().regex(UUID) }))
  .handler(({ data }): Promise<SaveActionResult> => withDb((db) => discardActionIn(db, data.id)))
