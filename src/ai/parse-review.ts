// Ticket 06: checks a Gemini reply (ARCHITECTURE.md section 7).
// Two kinds of problem:
// - The reply as a whole is unusable (not JSON, wrong shape, rubric ids missing,
//   unknown or repeated). It is rejected, so gemini.ts can retry once.
// - One item breaks an evidence rule (long quote, score >= 1 without quote or
//   location). The item is kept exactly as the AI sent it and gets flag reasons
//   for the officer. Nothing is fixed quietly. Ticket 07 saves the flags to
//   criterion_scores.ai_flags.
import '@tanstack/react-start/server-only'
import { ALL_ITEMS } from '../rubric'
import { aiReviewSchema, type AiCriterion, type AiReview } from '../prompts/review-schema'

export const MAX_QUOTE_WORDS = 25

export type AiFlag = 'quote-too-long' | 'missing-quote' | 'missing-location'

export type FlaggedCriterion = AiCriterion & { flags: AiFlag[] }

export type ParsedReview = Omit<AiReview, 'criteria'> & {
  /** One per rubric item, in rubric order. */
  criteria: FlaggedCriterion[]
}

export type ParseResult = { ok: true; review: ParsedReview } | { ok: false; error: string }

export function wordCount(text: string): number {
  const t = text.trim()
  return t === '' ? 0 : t.split(/\s+/).length
}

/** Flag reasons for one item. An empty list means the item passed every check. */
export function flagsFor(c: AiCriterion): AiFlag[] {
  const flags: AiFlag[] = []
  if (wordCount(c.quote) > MAX_QUOTE_WORDS) flags.push('quote-too-long')
  if (c.score !== null && c.score >= 1) {
    if (c.quote.trim() === '') flags.push('missing-quote')
    if (c.location.trim() === '') flags.push('missing-location')
  }
  return flags
}

/** Problems with the id list: missing, unknown or repeated ids. Empty when the list is right. */
export function idProblems(ids: string[]): string[] {
  const expected = new Set(ALL_ITEMS.map((i) => i.id))
  const seen = new Set<string>()
  const repeated = new Set<string>()
  const unknown: string[] = []
  for (const id of ids) {
    if (seen.has(id)) repeated.add(id)
    seen.add(id)
    if (!expected.has(id)) unknown.push(id)
  }
  const missing = [...expected].filter((id) => !seen.has(id))
  const problems: string[] = []
  if (missing.length) problems.push(`missing ids: ${missing.join(', ')}`)
  if (unknown.length) problems.push(`unknown ids: ${unknown.join(', ')}`)
  if (repeated.size) problems.push(`repeated ids: ${[...repeated].join(', ')}`)
  return problems
}

/** Parses and checks the raw reply text from Gemini. */
export function parseReview(raw: string): ParseResult {
  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch {
    return { ok: false, error: 'The reply is not valid JSON.' }
  }

  const parsed = aiReviewSchema.safeParse(json)
  if (!parsed.success) {
    const issues = parsed.error.issues
      .slice(0, 5)
      .map((i) => `${i.path.join('.') || '(reply)'}: ${i.message}`)
    return { ok: false, error: `The reply does not match the review schema (${issues.join('; ')}).` }
  }

  const review = parsed.data
  const problems = idProblems(review.criteria.map((c) => c.id))
  if (problems.length) {
    return { ok: false, error: `The reply does not cover the rubric exactly (${problems.join('; ')}).` }
  }

  const byId = new Map(review.criteria.map((c) => [c.id, c]))
  const criteria = ALL_ITEMS.map((item) => {
    const c = byId.get(item.id)!
    return { ...c, flags: flagsFor(c) }
  })
  return { ok: true, review: { ...review, criteria } }
}
