import { describe, expect, it } from 'vitest'
import { ALL_ITEMS, DIMENSIONS, RUBRIC_VERSION } from './rubric'

describe('rubric', () => {
  it('is version v2.8', () => {
    expect(RUBRIC_VERSION).toBe('v2.8')
  })

  it('has 6 dimensions and 28 items with unique ids', () => {
    expect(DIMENSIONS).toHaveLength(6)
    expect(ALL_ITEMS).toHaveLength(28)
    expect(new Set(ALL_ITEMS.map((i) => i.id)).size).toBe(28)
  })

  it('has weights 20 · 20 · 20 · 15 · 15 · 10 that add up to 100', () => {
    const weights = DIMENSIONS.map((d) => d.weight)
    expect(weights).toEqual([20, 20, 20, 15, 15, 10])
    expect(weights.reduce((a, b) => a + b, 0)).toBe(100)
  })

  it('has exactly the 8 critical items CG1–CG8', () => {
    const critical = Object.fromEntries(ALL_ITEMS.filter((i) => i.criticalGap).map((i) => [i.id, i.criticalGap]))
    expect(critical).toEqual({
      '1.2': 'CG1',
      '2.2': 'CG2',
      '2.4': 'CG3',
      '3.2': 'CG4',
      '3.3': 'CG5',
      '4.1': 'CG6',
      '4.2': 'CG7',
      '3.6': 'CG8',
    })
  })
})
