import { describe, expect, it } from 'vitest'
import { ALL_ITEMS } from '../rubric'
import { aiScoreDifferences, progressOf, resultOf, type ScoreRowLite } from './review-summary'

const ids = ALL_ITEMS.map((i) => i.id)
const rows = (over: (id: string, i: number) => Partial<ScoreRowLite> = () => ({})): ScoreRowLite[] =>
  ids.map((criterionId, i) => ({ criterionId, aiScore: 2, finalScore: null, finalIsNa: false, status: 'pending', ...over(criterionId, i) }))

describe('progressOf', () => {
  it('counts verified items', () => {
    expect(progressOf(rows((_, i) => (i < 3 ? { status: 'accepted', finalScore: 2 } : {})))).toEqual({ done: 3, total: 28, complete: false })
  })
  it('is not complete with no scores', () => {
    expect(progressOf([])).toEqual({ done: 0, total: 28, complete: false })
  })
  it('is not complete when rubric items are missing, even if every row is verified', () => {
    const verified = rows(() => ({ status: 'accepted', finalScore: 2 }))
    expect(progressOf(verified).complete).toBe(true)
    expect(progressOf(verified.slice(0, 27))).toEqual({ done: 27, total: 28, complete: false })
  })
})

describe('resultOf', () => {
  it('is null (Provisional) until every item is verified', () => {
    expect(resultOf(rows((_, i) => (i < 27 ? { status: 'accepted', finalScore: 4 } : {})))).toBeNull()
  })
  it('uses final scores once complete, with N/A as null', () => {
    const all4 = resultOf(rows(() => ({ status: 'edited', finalScore: 4 })))
    expect(all4).toEqual({ overall: 100, rating: 'Strong' })
    const withNa = resultOf(rows((_, i) => ({ status: 'edited', finalScore: i === 0 ? null : 4, finalIsNa: i === 0 })))
    expect(withNa?.overall).toBe(100)
  })
})

describe('aiScoreDifferences', () => {
  it('counts items whose AI score changed', () => {
    const a = rows()
    const b = rows((_, i) => (i < 4 ? { aiScore: 3 } : {}))
    expect(aiScoreDifferences(a, b)).toBe(4)
  })
  it('counts N/A versus a score as different, and missing items as different', () => {
    const a = rows((_, i) => (i === 0 ? { aiScore: null } : {}))
    expect(aiScoreDifferences(a, rows().slice(0, 27))).toBe(2)
  })
})
