import { describe, expect, it } from 'vitest'
import { acceptedState, checkEdit, diffFinal, editInputSchema, editedState, scoreKeySchema, type FinalState } from './score-rules'

const pending: FinalState = { finalScore: null, finalIsNa: false, finalNote: '', status: 'pending' }
const reviewId = '0b5f3c1e-6a2d-4f7e-9c11-2a3b4c5d6e7f'

describe('checkEdit', () => {
  it('refuses a score without a note', () => {
    expect(checkEdit(2, '')).toEqual({ ok: false, error: 'Add a note explaining your score.' })
    expect(checkEdit(2, '   \n ')).toEqual({ ok: false, error: 'Add a note explaining your score.' })
  })
  it('asks for a reason when the item is marked N/A', () => {
    expect(checkEdit(null, '')).toEqual({ ok: false, error: 'Explain why this item cannot apply.' })
  })
  it('accepts a note and trims it', () => {
    expect(checkEdit(0, '  No mention in the plan. ')).toEqual({ ok: true, note: 'No mention in the plan.' })
  })
})

describe('acceptedState / editedState', () => {
  it('accepting copies the AI score, and AI N/A stays N/A', () => {
    expect(acceptedState(3)).toEqual({ finalScore: 3, finalIsNa: false, finalNote: '', status: 'accepted' })
    expect(acceptedState(null)).toEqual({ finalScore: null, finalIsNa: true, finalNote: '', status: 'accepted' })
  })
  it('an edit to N/A sets final_is_na and no score', () => {
    expect(editedState(null, 'No rivers in the district')).toEqual({
      finalScore: null,
      finalIsNa: true,
      finalNote: 'No rivers in the district',
      status: 'edited',
    })
  })
})

describe('diffFinal', () => {
  it('gives one entry per changed field, with old and new values as text', () => {
    expect(diffFinal(pending, editedState(2, 'Partly covered'))).toEqual([
      { field: 'final_score', oldValue: null, newValue: '2' },
      { field: 'final_note', oldValue: '', newValue: 'Partly covered' },
      { field: 'status', oldValue: 'pending', newValue: 'edited' },
    ])
  })
  it('logs a change to N/A and back', () => {
    const scored = editedState(2, 'Partly covered')
    const na = editedState(null, 'Partly covered')
    expect(diffFinal(scored, na)).toEqual([
      { field: 'final_score', oldValue: '2', newValue: null },
      { field: 'final_is_na', oldValue: 'false', newValue: 'true' },
    ])
  })
  it('gives nothing when nothing changed', () => {
    const s = editedState(2, 'Same')
    expect(diffFinal(s, editedState(2, 'Same'))).toEqual([])
  })
})

describe('input schemas', () => {
  it('only allows rubric items and UUID review ids', () => {
    expect(scoreKeySchema.safeParse({ reviewId, criterionId: '1.1' }).success).toBe(true)
    expect(scoreKeySchema.safeParse({ reviewId, criterionId: '9.9' }).success).toBe(false)
    expect(scoreKeySchema.safeParse({ reviewId: 'abc', criterionId: '1.1' }).success).toBe(false)
  })
  it('only allows whole scores 0–4 or null (N/A)', () => {
    const base = { reviewId, criterionId: '1.1', note: 'x' }
    for (const score of [0, 4, null]) expect(editInputSchema.safeParse({ ...base, score }).success).toBe(true)
    for (const score of [-1, 5, 2.5, '2']) expect(editInputSchema.safeParse({ ...base, score }).success).toBe(false)
  })
})
