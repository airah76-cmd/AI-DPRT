// Ticket 05: accept or edit one criterion score. Each save updates the row and
// writes one audit_log row per changed field in the same transaction.
// There is deliberately no "accept all".
import { createServerFn } from '@tanstack/react-start'
import { and, eq } from 'drizzle-orm'
import { withDb, type Db } from '../db/client.ts'
import { criterionScores, reviews } from '../db/schema.ts'
import {
  acceptedState,
  checkEdit,
  diffFinal,
  editInputSchema,
  editedState,
  scoreKeySchema,
  type EditInput,
  type FinalState,
} from '../lib/score-rules'
import { logChanges } from './audit'
import { verifyScoreColumns, type VerifyScore } from './reviews'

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

/** Verify screen → "Accept". AI reviews only. */
export const acceptScore = createServerFn({ method: 'POST' })
  .validator(scoreKeySchema)
  .handler(({ data }) => withDb((db) => acceptScoreIn(db, data)))

/** Verify screen → "Save change" / manual score. A note is required; for N/A it is the reason. */
export const editScore = createServerFn({ method: 'POST' })
  .validator(editInputSchema)
  .handler(({ data }) => withDb((db) => editScoreIn(db, data)))
