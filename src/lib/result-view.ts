// Ticket 08: turns saved criterion scores into what the Result screen shows.
// Only verified final scores count; AI scores of pending items are never used.
// Pure functions (no database), so they can be unit-tested.
import { ALL_ITEMS, DIMENSIONS } from '../rubric'
import { calculate, type Rating, type Score, type ScoreWorking } from '../scoring'
import { progressOf, type Progress, type ScoreRowLite } from './review-summary'

export type ResultScoreRow = ScoreRowLite & { linkedAgency: string | null }

/** One item in the working: a verified score (null = N/A), or not verified yet. */
export type ItemResult = { id: string; pending: true } | { id: string; pending: false; score: Score }

export type ResultView = {
  progress: Progress
  working: ScoreWorking
  /** Every item of each dimension, so "not verified yet" can be told apart from N/A. */
  itemsByDimension: Record<number, ItemResult[]>
  /** Critical items verified at 2 or more. N/A ones are in working.criticalNotApplicable. */
  criticalNotGaps: { id: string; code: string; score: number; linkedAgency: string | null }[]
  /** Critical items not verified yet: whether they are gaps is not known. */
  criticalPending: { id: string; code: string }[]
}

/** Final scores of verified items only. Pending items are left out altogether. */
export function verifiedScores(rows: ScoreRowLite[]): Record<string, Score> {
  return Object.fromEntries(rows.filter((s) => s.status !== 'pending').map((s) => [s.criterionId, s.finalIsNa ? null : s.finalScore]))
}

const byCode = (a: string, b: string) => a.localeCompare(b)

export function resultView(rows: ResultScoreRow[]): ResultView {
  const finals = verifiedScores(rows)
  const agency = new Map(rows.map((s) => [s.criterionId, s.linkedAgency]))
  const working = calculate(finals)
  // In code order (CG1–CG8), as in the mockup; the rubric has CG8 before CG6.
  const critical = ALL_ITEMS.filter((i) => i.criticalGap).sort((a, b) => byCode(a.criticalGap!, b.criticalGap!))
  return {
    progress: progressOf(rows),
    working: {
      ...working,
      criticalGaps: [...working.criticalGaps].sort((a, b) => byCode(a.code, b.code)),
      criticalNotApplicable: [...working.criticalNotApplicable].sort((a, b) => byCode(a.code, b.code)),
    },
    itemsByDimension: Object.fromEntries(
      DIMENSIONS.map((d) => [
        d.id,
        d.items.map((i): ItemResult => (i.id in finals ? { id: i.id, pending: false, score: finals[i.id] } : { id: i.id, pending: true })),
      ]),
    ),
    criticalNotGaps: critical.flatMap((i) => {
      const score = finals[i.id]
      return typeof score === 'number' && score >= 2 ? [{ id: i.id, code: i.criticalGap!, score, linkedAgency: agency.get(i.id) ?? null }] : []
    }),
    criticalPending: critical.filter((i) => !(i.id in finals)).map((i) => ({ id: i.id, code: i.criticalGap! })),
  }
}

// ---------- saved score ----------

export type SavedResult = { overallScore: number | null; rating: Rating | null }

/** What to save on the review: null while items are pending. overall_score has 2 decimals; the rating uses full precision. */
export function resultToSave(view: ResultView): { overallScore: number; rating: Rating } | null {
  if (!view.progress.complete) return null
  return { overallScore: Number(view.working.overall.toFixed(2)), rating: view.working.rating }
}

// ---------- missing documents ----------

export type MissingDocument = { title: string; source: 'officer' | 'ai' | 'both' }

const key = (title: string) => title.trim().replace(/\s+/g, ' ').toLowerCase()

/** The officer's list, then what only the AI found. The same title in both is listed once. */
export function missingDocumentsOf(officer: string[], ai: string[]): MissingDocument[] {
  const found = new Map<string, MissingDocument>()
  for (const [titles, source] of [[officer, 'officer'], [ai, 'ai']] as const) {
    for (const raw of titles) {
      const title = raw.trim()
      if (!title) continue
      const known = found.get(key(title))
      if (!known) found.set(key(title), { title, source })
      else if (known.source !== source) known.source = 'both'
    }
  }
  return [...found.values()]
}

// ---------- policy reference ----------

export const POLICY_MAX = 300

/**
 * The reference the officer is asked to confirm: the review's own, otherwise the
 * plan's. Once confirmed, the review's value stands on its own.
 */
export function shownPolicy(review: { aiPolicyReference: string | null; policyConfirmed: boolean }, plan: { policyReference: string | null }): string | null {
  return review.aiPolicyReference ?? (review.policyConfirmed ? null : plan.policyReference)
}

export function checkPolicy(value: string): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = value.trim()
  if (!trimmed) return { ok: false, error: 'Enter the directive the plan cites.' }
  if (trimmed.length > POLICY_MAX) return { ok: false, error: `Keep the reference to ${POLICY_MAX} characters or fewer.` }
  return { ok: true, value: trimmed }
}
