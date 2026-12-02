// Pure helpers that turn saved criterion scores into what the plan screens show.
// No database access, so they can be unit-tested.
import { ALL_ITEMS } from '../rubric'
import { calculate, type Rating, type Score } from '../scoring'

/** The parts of a criterion_scores row these helpers need. */
export type ScoreRowLite = {
  criterionId: string
  aiScore: number | null
  finalScore: number | null
  finalIsNa: boolean
  status: 'pending' | 'accepted' | 'edited'
}

export type Progress = { done: number; total: number; complete: boolean }
export type ReviewResult = { overall: number; rating: Rating }

const RUBRIC_IDS = new Set(ALL_ITEMS.map((i) => i.id))

/**
 * Verified items out of the 28 in the rubric. Complete only when every rubric
 * item has a verified row: a review with missing rows is never complete.
 */
export function progressOf(scores: ScoreRowLite[]): Progress {
  const verified = new Set(scores.filter((s) => s.status !== 'pending' && RUBRIC_IDS.has(s.criterionId)).map((s) => s.criterionId))
  const total = RUBRIC_IDS.size
  return { done: verified.size, total, complete: verified.size === total }
}

/** The officer's final score for one item: null when marked N/A. */
const finalOf = (s: ScoreRowLite): Score => (s.finalIsNa ? null : s.finalScore)

/** Score and rating, only once every item is verified; otherwise null ("Provisional"). */
export function resultOf(scores: ScoreRowLite[]): ReviewResult | null {
  if (!progressOf(scores).complete) return null
  const r = calculate(Object.fromEntries(scores.map((s) => [s.criterionId, finalOf(s)])))
  return { overall: r.overall, rating: r.rating }
}

/**
 * Repeat-run check: how many items got a different AI score in two AI runs of
 * the same plan. An item missing from one run counts as different.
 */
export function aiScoreDifferences(a: ScoreRowLite[], b: ScoreRowLite[]): number {
  const bMap = new Map(b.map((s) => [s.criterionId, s.aiScore]))
  const ids = new Set([...a.map((s) => s.criterionId), ...bMap.keys()])
  const aMap = new Map(a.map((s) => [s.criterionId, s.aiScore]))
  let diff = 0
  for (const id of ids) {
    if (!aMap.has(id) || !bMap.has(id) || aMap.get(id) !== bMap.get(id)) diff++
  }
  return diff
}
