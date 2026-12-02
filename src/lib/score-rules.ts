// Ticket 05: the rules for accepting and editing one criterion score, and the
// audit entries each change produces. Pure functions (no database), so the
// server functions in src/server/scores.ts stay thin and these can be tested.
import { z } from 'zod'
import { ALL_ITEMS } from '../rubric'

export type ScoreStatus = 'pending' | 'accepted' | 'edited'

/** The officer-owned columns of a criterion_scores row. */
export type FinalState = {
  finalScore: number | null
  finalIsNa: boolean
  finalNote: string
  status: ScoreStatus
}

/** One audit_log row: a column name with its old and new value as text. */
export type FieldChange = { field: string; oldValue: string | null; newValue: string | null }

export const NOTE_MAX = 2000

const criterionIds = new Set(ALL_ITEMS.map((i) => i.id))

/** A Postgres UUID as gen_random_uuid() makes them. */
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const scoreKeySchema = z.object({
  reviewId: z.string().regex(UUID),
  criterionId: z.string().refine((id) => criterionIds.has(id), 'Unknown rubric item'),
})

/** `score` is 0–4, or null for N/A. */
export const editInputSchema = scoreKeySchema.extend({
  score: z.number().int().min(0).max(4).nullable(),
  note: z.string().max(NOTE_MAX),
})
export type EditInput = z.infer<typeof editInputSchema>

/**
 * Checks an edit. A note is always required; for N/A it is the reason the item
 * cannot apply. Returns the trimmed note or the message to show the officer.
 */
export function checkEdit(score: number | null, note: string): { ok: true; note: string } | { ok: false; error: string } {
  const trimmed = note.trim()
  if (!trimmed) {
    return { ok: false, error: score === null ? 'Explain why this item cannot apply.' : 'Add a note explaining your score.' }
  }
  return { ok: true, note: trimmed }
}

/** Accepting the AI draft: the final score is the AI score (AI N/A stays N/A). */
export function acceptedState(aiScore: number | null): FinalState {
  return { finalScore: aiScore, finalIsNa: aiScore === null, finalNote: '', status: 'accepted' }
}

/** An officer edit (AI review) or an officer score (manual review). */
export function editedState(score: number | null, note: string): FinalState {
  return { finalScore: score, finalIsNa: score === null, finalNote: note, status: 'edited' }
}

const COLUMNS: { key: keyof FinalState; field: string }[] = [
  { key: 'finalScore', field: 'final_score' },
  { key: 'finalIsNa', field: 'final_is_na' },
  { key: 'finalNote', field: 'final_note' },
  { key: 'status', field: 'status' },
]

const asText = (v: FinalState[keyof FinalState]): string | null => (v === null ? null : String(v))

/** One entry per column whose value changes. No change, no entries. */
export function diffFinal(before: FinalState, after: FinalState): FieldChange[] {
  return COLUMNS.filter(({ key }) => before[key] !== after[key]).map(({ key, field }) => ({
    field,
    oldValue: asText(before[key]),
    newValue: asText(after[key]),
  }))
}
