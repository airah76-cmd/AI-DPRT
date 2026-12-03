// Ticket 09: the text of review.csv and actions.csv. Pure functions (no database).
// Headings are in English; quotes, notes and actions stay as written (ARCHITECTURE.md §13 q4).
import { ALL_ITEMS, DIMENSIONS } from '../rubric'
import { formatScore } from '../scoring'
import type { ActionCheck, ActionFields } from './action-rules'
import { scoreLabel } from './format'
import type { ResultView } from './result-view'

export const DISCLAIMER = 'Draft for officer verification. Not an official assessment.'

type Cell = string | number | null

/** Excel shows Malay letters and dashes correctly only when the file starts with this mark. */
const BOM = '﻿'

function cell(value: Cell): string {
  if (value === null) return ''
  let s = String(value).replace(/\r\n?/g, '\n')
  // A cell starting with one of these would run as a formula in Excel. The text
  // comes from plans and the AI, so an apostrophe keeps it as plain text.
  if (typeof value === 'string' && /^\s*[=+\-@]/.test(s)) s = `'${s}`
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(rows: Cell[][]): string {
  return BOM + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
}

export type CsvPlan = { pbtName: string; title: string; year: number }
export type CsvReview = {
  id: string
  kind: 'ai' | 'manual'
  rubricVersion: string
  promptVersion: string | null
  modelName: string | null
  createdAt: Date
}
export type CsvScore = {
  criterionId: string
  aiScore: number | null
  aiQuote: string
  aiLocation: string
  aiNote: string
  linkedAgency: string | null
  quoteCheckNote: string
  finalScore: number | null
  finalIsNa: boolean
  finalNote: string
  status: 'pending' | 'accepted' | 'edited'
}

/** 'YYYY-MM-DD' in Malaysia (UTC+8). */
const day = (d: Date) => new Date(d.getTime() + 8 * 3_600_000).toISOString().slice(0, 10)

function head(plan: CsvPlan, review: CsvReview): Cell[][] {
  return [
    [DISCLAIMER],
    ['PBT', plan.pbtName],
    ['Plan', plan.title],
    ['Plan year', plan.year],
    ['Review kind', review.kind === 'manual' ? 'Manual' : 'AI draft for officer verification'],
    ['Review ID', review.id],
    ['Review date', day(review.createdAt)],
    ['Rubric version', review.rubricVersion],
    ['Prompt version', review.promptVersion ?? 'Not used'],
    ['AI model', review.modelName ?? 'Not used'],
  ]
}

export function reviewCsv(plan: CsvPlan, review: CsvReview, scores: CsvScore[], result: ResultView): string {
  const manual = review.kind === 'manual'
  const { done, total, complete } = result.progress
  const provisional = complete ? '' : ' (provisional)'
  const byId = new Map(scores.map((s) => [s.criterionId, s]))
  return toCsv([
    ...head(plan, review),
    ['Items verified', `${done} of ${total}`],
    ['Overall score out of 100', done === 0 ? 'Not scored yet' : formatScore(result.working.overall) + provisional],
    ['Rating', done === 0 ? 'Not rated yet' : result.working.rating + provisional],
    [],
    ['Item', 'Title', 'Dimension', 'Critical item', 'AI score', 'Final score', 'Quote', 'Location', 'Quote check', 'Linked agency', 'AI note', 'Officer note', 'Status'],
    ...ALL_ITEMS.map((item): Cell[] => {
      const s = byId.get(item.id)
      const dimension = DIMENSIONS.find((d) => d.id === item.dimensionId)!
      return [
        item.id,
        item.title,
        `${dimension.id}. ${dimension.title}`,
        item.criticalGap ?? null,
        // A manual review has no AI score; null there does not mean N/A.
        !s || manual ? null : scoreLabel(s.aiScore),
        !s || s.status === 'pending' ? null : scoreLabel(s.finalIsNa ? null : s.finalScore),
        s?.aiQuote ?? null,
        s?.aiLocation ?? null,
        s?.quoteCheckNote ?? null,
        s?.linkedAgency ?? null,
        s?.aiNote ?? null,
        s?.finalNote ?? null,
        s?.status ?? 'pending',
      ]
    }),
  ])
}

export type CsvAction = ActionFields & ActionCheck & { criteriaAddressed: string[]; confirmed: boolean }

export function actionsCsv(plan: CsvPlan, review: CsvReview, actions: CsvAction[]): string {
  return toCsv([
    ...head(plan, review),
    [],
    ['No.', 'Items addressed', 'Critical gaps', 'Action', 'Owner', 'Deadline', 'Resources', 'Indicator', 'Status', 'Officer', 'Items now scored 3+'],
    ...actions.map((a, i): Cell[] => [
      i + 1,
      a.criteriaAddressed.join('; '),
      a.criticalGaps.map((g) => (g.pending ? `${g.code} (not verified yet)` : g.code)).join('; '),
      a.description,
      a.owner,
      a.deadline,
      a.resources,
      a.indicator,
      a.status,
      a.confirmed ? 'Confirmed' : 'Draft',
      a.raisedItems.join('; '),
    ]),
  ])
}

/** e.g. ai-dprt-actions-seberang-perai-2018-1a2b3c4d.csv */
export function csvFilename(kind: 'review' | 'actions', plan: CsvPlan, reviewId: string): string {
  const name = plan.pbtName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return ['ai-dprt', kind, name, plan.year, reviewId.slice(0, 8)].filter((p) => p !== '').join('-') + '.csv'
}
