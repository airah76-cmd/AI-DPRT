// Score calculation (BRIEF.md section 7). Done in code, never by the AI.
import { DIMENSIONS } from './rubric'

/** A score of 0–4, or null for N/A. */
export type Score = number | null

export type Rating = 'Strong' | 'Established' | 'Developing' | 'Initial'

export type DimensionWorking = {
  id: number
  title: string
  weight: number
  scores: Score[]
  average: number | null // null when every item is N/A
  points: number
}

export type ScoreWorking = {
  dimensions: DimensionWorking[]
  overall: number
  baseRating: Rating
  criticalGaps: { id: string; code: string; score: number }[]
  capped: boolean // true when the cap rule lowered the rating
  rating: Rating
}

export function dimensionAverage(scores: Score[]): number | null {
  const counted = scores.filter((s): s is number => s !== null)
  if (counted.length === 0) return null
  return counted.reduce((a, b) => a + b, 0) / counted.length
}

export function dimensionPoints(average: number | null, weight: number): number {
  // Open question (ARCHITECTURE.md §13): how to treat an all-N/A dimension. For now it scores 0.
  if (average === null) return 0
  return (average / 4) * weight
}

export function baseRating(score: number): Rating {
  if (score >= 80) return 'Strong'
  if (score >= 60) return 'Established'
  if (score >= 40) return 'Developing'
  return 'Initial'
}

const ORDER: Rating[] = ['Initial', 'Developing', 'Established', 'Strong']

/** Cap rule: any critical gap → rating no higher than Developing. */
export function finalRating(score: number, gapCount: number): Rating {
  const base = baseRating(score)
  if (gapCount > 0 && ORDER.indexOf(base) > ORDER.indexOf('Developing')) return 'Developing'
  return base
}

/** Works out the full result from a map of criterion id → final score. */
export function calculate(scores: Record<string, Score>): ScoreWorking {
  const dimensions = DIMENSIONS.map((d) => {
    const s = d.items.map((i) => scores[i.id] ?? null)
    const average = dimensionAverage(s)
    return { id: d.id, title: d.title, weight: d.weight, scores: s, average, points: dimensionPoints(average, d.weight) }
  })
  const overall = dimensions.reduce((sum, d) => sum + d.points, 0)
  const criticalGaps = DIMENSIONS.flatMap((d) => d.items)
    .filter((i) => i.criticalGap)
    .flatMap((i) => {
      const s = scores[i.id]
      return s !== null && s !== undefined && s <= 1 ? [{ id: i.id, code: i.criticalGap!, score: s }] : []
    })
  const base = baseRating(overall)
  const rating = finalRating(overall, criticalGaps.length)
  return { dimensions, overall, baseRating: base, criticalGaps, capped: rating !== base, rating }
}
