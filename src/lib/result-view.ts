// Ticket 08: turns saved criterion scores into what the Result screen shows.
// Only verified final scores count; AI scores of pending items are never used.
// Pure functions (no database), so they can be unit-tested.
import { ALL_ITEMS, DIMENSIONS } from '../rubric'
import { calculate, type Rating, type Score, type ScoreWorking } from '../scoring'
import { progressOf, type Progress, type ScoreRowLite } from './review-summary'

export type ResultScoreRow = ScoreRowLite & { linkedAgency: string | null }

const RUBRIC_IDS = new Set(ALL_ITEMS.map((i) => i.id))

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

// ---------- evidence for "Fix these first" (ticket 14) ----------

export type EvidenceRow = {
  criterionId: string
  aiQuote: string
  aiLocation: string
  quoteCheck: 'found' | 'page-mismatch' | 'none'
  quoteCheckNote: string
}

/** The AI's quote for one critical item. `checkNote` is set when the quote was not matched as cited. */
export type GapEvidence = { quote: string; section: string; page: number | null; checkNote: string }

// Optional brackets, so "[p.2]" (the plan text's own marker) leaves no "[]" behind.
const PAGE = /\[?\b(?:p|pp|page|ms|muka surat)\.?\s*(\d+)\]?/i

/** "Perkara 3, p.2" → section "Perkara 3", page 2. The first page number found is the one linked. */
export function locationParts(location: string): { section: string; page: number | null } {
  const m = PAGE.exec(location)
  if (!m) return { section: location.trim(), page: null }
  const section = (location.slice(0, m.index) + location.slice(m.index + m[0].length)).replace(/^[\s,;·–-]+|[\s,;·–-]+$/g, '').trim()
  return { section, page: Number(m[1]) }
}

/** Evidence for the critical items only, keyed by criterion id. */
export function evidenceOf(rows: EvidenceRow[]): Record<string, GapEvidence> {
  const critical = new Set(ALL_ITEMS.filter((i) => i.criticalGap).map((i) => i.id))
  return Object.fromEntries(
    rows
      .filter((r) => critical.has(r.criterionId))
      .map((r) => {
        const quote = r.aiQuote.trim()
        return [r.criterionId, { quote, ...locationParts(r.aiLocation), checkNote: quote && r.quoteCheck !== 'found' ? r.quoteCheckNote : '' }]
      }),
  )
}

// ---------- who decided the scores (ticket 14) ----------

/**
 * Counted from each score's status, which every Verify change sets and logs in
 * audit_log: "accepted" = the AI's score kept, "edited" = the officer changed it
 * (or, on a manual review, entered it).
 */
export type WhoDecided = { aiDrafted: number; accepted: number; changed: number; pending: number }

export function whoDecided(kind: 'ai' | 'manual', rows: Pick<ScoreRowLite, 'criterionId' | 'status'>[]): WhoDecided {
  // Same 28 rubric items that the progress count uses.
  const inRubric = rows.filter((r) => RUBRIC_IDS.has(r.criterionId))
  const count = (s: ScoreRowLite['status']) => inRubric.filter((r) => r.status === s).length
  return { aiDrafted: kind === 'ai' ? inRubric.length : 0, accepted: count('accepted'), changed: count('edited'), pending: count('pending') }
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
