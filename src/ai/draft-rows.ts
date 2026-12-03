// Ticket 07: turns a checked Gemini review into the rows to save. Pure: no
// database and no network, so it can be unit-tested. The AI's scores, quotes and
// notes are copied as sent; the officer-owned columns keep their defaults.
import '@tanstack/react-start/server-only'
import { ALL_ITEMS } from '../rubric'
import { calculate } from '../scoring'
import type { ParsedReview } from './parse-review'
import { checkQuote, splitPages } from './quote-check'

/** 'YYYY-MM-DD' when the text is a real calendar date, otherwise null. */
export function realDate(text: string): string | null {
  const t = text.trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return null
  const d = new Date(`${t}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(t) ? t : null
}

export function draftScoreRows(review: ParsedReview, planText: string) {
  const pages = splitPages(planText)
  return review.criteria.map((c) => {
    const check = checkQuote(c.quote, c.location, pages)
    return {
      criterionId: c.id,
      aiScore: c.score,
      aiQuote: c.quote,
      aiLocation: c.location,
      aiNote: c.note,
      linkedAgency: c.linked_agency?.trim() || null,
      quoteCheck: check.status,
      quoteCheckNote: check.note,
      aiFlags: c.flags as string[],
    }
  })
}

const RUBRIC_IDS = new Set(ALL_ITEMS.map((i) => i.id))

/** Actions for critical gaps (by the AI's scores) first; otherwise the AI's order. */
export function draftActionRows(review: ParsedReview) {
  const gaps = new Set(calculate(Object.fromEntries(review.criteria.map((c) => [c.id, c.score]))).criticalGaps.map((g) => g.id))
  const rows = review.draft_actions.map((a) => ({
    criteriaAddressed: [...new Set(a.criteria_addressed.map((id) => id.trim()))].filter((id) => RUBRIC_IDS.has(id)),
    description: a.description,
    owner: a.owner.trim() || 'to be confirmed by PBT',
    deadline: realDate(a.target_date),
    indicator: a.indicator,
  }))
  const isCritical = (r: (typeof rows)[number]) => r.criteriaAddressed.some((id) => gaps.has(id))
  return [...rows.filter(isCritical), ...rows.filter((r) => !isCritical(r))].map((r, sortOrder) => ({ ...r, sortOrder }))
}
