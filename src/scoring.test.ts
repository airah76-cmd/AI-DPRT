import { describe, expect, it } from 'vitest'
import { ALL_ITEMS } from './rubric'
import { baseRating, calculate, dimensionAverage, dimensionPoints, finalRating, formatScore, type Score } from './scoring'

/** Every item scored `value`, with any overrides. */
function allScores(value: Score, overrides: Record<string, Score> = {}): Record<string, Score> {
  return { ...Object.fromEntries(ALL_ITEMS.map((i) => [i.id, value])), ...overrides }
}

// Final scores from the Result mockup (mockup/project/Result.dc.html), in rubric order.
const MOCKUP_ROWS: Record<number, number[]> = {
  1: [2, 1, 0, 1, 0],
  2: [3, 2, 2, 1, 0],
  3: [1, 2, 2, 1, 0, 0],
  4: [1, 0, 1, 2],
  5: [0, 0, 1, 0],
  6: [2, 1, 1, 0],
}
const MOCKUP: Record<string, Score> = Object.fromEntries(
  Object.entries(MOCKUP_ROWS).flatMap(([dim, row]) =>
    ALL_ITEMS.filter((i) => i.dimensionId === Number(dim)).map((item, n) => [item.id, row[n]]),
  ),
)

describe('dimension average and points', () => {
  it('leaves N/A out of the average', () => {
    expect(dimensionAverage([4, null, 2])).toBe(3)
    expect(dimensionAverage([null, null, 1])).toBe(1)
  })

  it('points = (average ÷ 4) × weight', () => {
    expect(dimensionPoints(2, 20)).toBe(10)
    expect(dimensionPoints(4, 15)).toBe(15)
    expect(dimensionPoints(0.25, 15)).toBeCloseTo(0.9375, 10)
  })

  it('overall = sum of the six dimension points', () => {
    const r = calculate(MOCKUP)
    expect(r.overall).toBeCloseTo(r.dimensions.reduce((s, d) => s + d.points, 0), 10)
    expect(calculate(allScores(4)).overall).toBe(100)
    expect(calculate(allScores(0)).overall).toBe(0)
  })
})

describe('rating bands', () => {
  it.each([
    [39.99, 'Initial'],
    [40, 'Developing'],
    [59.99, 'Developing'],
    [60, 'Established'],
    [79.99, 'Established'],
    [80, 'Strong'],
  ])('%f → %s', (score, rating) => {
    expect(baseRating(score)).toBe(rating)
  })
})

describe('critical gaps and the cap rule', () => {
  it('a critical item scored 0 or 1 is a gap; 2 or more is not', () => {
    const r = calculate(allScores(4, { '1.2': 0, '2.2': 1, '2.4': 2 }))
    expect(r.criticalGaps.map((g) => g.code)).toEqual(['CG1', 'CG2'])
  })

  it('a low score on a non-critical item is not a gap', () => {
    expect(calculate(allScores(4, { '1.1': 0 })).criticalGaps).toEqual([])
  })

  it('any critical gap caps the rating at Developing', () => {
    expect(finalRating(95, 1)).toBe('Developing')
    expect(finalRating(65, 1)).toBe('Developing')
    expect(finalRating(95, 0)).toBe('Strong')
    const r = calculate(allScores(4, { '4.2': 1 }))
    expect(r.baseRating).toBe('Strong')
    expect(r.rating).toBe('Developing')
    expect(r.capped).toBe(true)
  })

  it('the cap never raises a lower rating', () => {
    expect(finalRating(30, 3)).toBe('Initial')
    expect(finalRating(50, 3)).toBe('Developing')
    const r = calculate(MOCKUP)
    expect(r.capped).toBe(false)
  })
})

describe('Result mockup example', () => {
  it('gives 24.2 · Initial · 5 critical gaps', () => {
    const r = calculate(MOCKUP)
    expect(formatScore(r.overall)).toBe('24.2')
    expect(r.rating).toBe('Initial')
    expect(r.criticalGaps.map((g) => g.code).sort()).toEqual(['CG1', 'CG3', 'CG6', 'CG7', 'CG8'])
    expect(r.dimensions.map((d) => d.points.toFixed(2))).toEqual(['4.00', '8.00', '5.00', '3.75', '0.94', '2.50'])
  })
})

describe('edge cases (ARCHITECTURE.md §6)', () => {
  it('a dimension where every item is N/A is "not scored", earns 0 points, and its weight is not spread', () => {
    const r = calculate(allScores(4, { '6.1': null, '6.2': null, '6.3': null, '6.4': null }))
    const d6 = r.dimensions.find((d) => d.id === 6)!
    expect(d6.scored).toBe(false)
    expect(d6.average).toBeNull()
    expect(d6.points).toBe(0)
    // The other five keep their own weights: 90, not rescaled to 100.
    expect(r.dimensions.filter((d) => d.id !== 6).every((d) => d.scored)).toBe(true)
    expect(r.overall).toBe(90)
  })

  it('keeps full precision and rounds only for display, to 1 decimal place', () => {
    const r = calculate(MOCKUP)
    expect(r.overall).toBe(24.1875)
    expect(formatScore(r.overall)).toBe('24.2')
    // 79.96 shows as 80.0 but is still rated on the full-precision value.
    expect(formatScore(79.96)).toBe('80.0')
    expect(baseRating(79.96)).toBe('Established')
  })

  it('a critical item marked N/A is not a gap, but is listed to be highlighted', () => {
    const r = calculate(allScores(4, { '3.6': null }))
    expect(r.criticalGaps).toEqual([])
    expect(r.criticalNotApplicable).toEqual([{ id: '3.6', code: 'CG8' }])
    expect(r.rating).toBe('Strong')
  })
})
