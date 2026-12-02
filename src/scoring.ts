// Score calculation (BRIEF.md section 7). Done in code, never by the AI.
// Edge-case decisions are in ARCHITECTURE.md section 6.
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
  scored: boolean // false when every item is N/A: shown as "not scored" and earns 0 points
  points: number
}

export type ScoreWorking = {
  dimensions: DimensionWorking[]
  overall: number // full precision; show it with formatScore
  baseRating: Rating
  criticalGaps: { id: string; code: string; score: number }[]
  criticalNotApplicable: { id: string; code: string }[] // critical items marked N/A: not gaps, but shown to the officer
  capped: boolean // true when the cap rule lowered the rating
  rating: Rating
}

export function dimensionAverage(scores: Score[]): number | null {
  const counted = scores.filter((s): s is number => s !== null)
  if (counted.length === 0) return null
  return counted.reduce((a, b) => a + b, 0) / counted.length
}

export function dimensionPoints(average: number | null, weight: number): number {
  // Every item N/A: the dimension is "not scored" and earns 0 points.
  // Its weight is NOT spread over the other dimensions (decided for ticket 03).
  if (average === null) return 0
  return (average / 4) * weight
}

/** Scores are kept at full precision; only the display rounds, to 1 decimal place. */
export function formatScore(score: number): string {
  return score.toFixed(1)
}

/** Uses the full-precision score: 79.99 is Established, even though it shows as 80.0. */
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
    return {
      id: d.id,
      title: d.title,
      weight: d.weight,
      scores: s,
      average,
      scored: average !== null,
      points: dimensionPoints(average, d.weight),
    }
  })
  const overall = dimensions.reduce((sum, d) => sum + d.points, 0)
  const criticalItems = DIMENSIONS.flatMap((d) => d.items).filter((i) => i.criticalGap)
  const criticalGaps = criticalItems.flatMap((i) => {
    const s = scores[i.id]
    return s !== null && s !== undefined && s <= 1 ? [{ id: i.id, code: i.criticalGap!, score: s }] : []
  })
  // A critical item marked N/A is not a gap (it has no 0 or 1 score), but the officer should see it.
  const criticalNotApplicable = criticalItems.filter((i) => scores[i.id] === null).map((i) => ({ id: i.id, code: i.criticalGap! }))
  const base = baseRating(overall)
  const rating = finalRating(overall, criticalGaps.length)
  return { dimensions, overall, baseRating: base, criticalGaps, criticalNotApplicable, capped: rating !== base, rating }
}
