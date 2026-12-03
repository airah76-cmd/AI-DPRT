import { describe, expect, it } from 'vitest'
import { ALL_ITEMS } from '../rubric'
import { DISCLAIMER, actionsCsv, csvFilename, reviewCsv, toCsv, type CsvReview, type CsvScore } from './csv'
import { resultView } from './result-view'

const plan = { pbtName: 'Majlis Bandaraya Seberang Perai', title: 'Pelan, banjir', year: 2018 }
const review: CsvReview = {
  id: '1a2b3c4d-0000-4000-8000-000000000000',
  kind: 'ai',
  rubricVersion: 'v2.8',
  promptVersion: 'review-v1',
  modelName: 'test-model',
  createdAt: new Date('2026-12-02T20:00:00Z'),
}
const score = (criterionId: string, over: Partial<CsvScore> = {}): CsvScore => ({
  criterionId,
  aiScore: 1,
  aiQuote: 'Kawasan “rawan” banjir – Seberang Jaya',
  aiLocation: 'Perkara 3, p.2',
  aiNote: 'note',
  linkedAgency: null,
  quoteCheckNote: '',
  finalScore: 2,
  finalIsNa: false,
  finalNote: 'reason',
  status: 'edited',
  ...over,
})
const build = (scores: CsvScore[], r = review) => reviewCsv(plan, r, scores, resultView(scores))
const lines = (csv: string) => csv.split('\r\n')

describe('toCsv', () => {
  it('starts with the BOM and quotes commas, quotes and line breaks', () => {
    expect(toCsv([['a,b', 'say "hi"', 'x\r\ny', null, 3]])).toBe('﻿"a,b","say ""hi""","x\ny",,3\r\n')
  })
  it('keeps text that looks like a formula as text', () => {
    expect(toCsv([['=1+1', ' @x', '-2 hari', 'a=b', -1]])).toBe("﻿'=1+1,' @x,'-2 hari,a=b,-1\r\n")
  })
})

describe('reviewCsv', () => {
  it('has the disclaimer first, then the review and all 28 items', () => {
    const csv = build(ALL_ITEMS.map((i) => score(i.id)))
    expect(lines(csv)[0]).toBe('﻿' + DISCLAIMER)
    expect(csv).toContain('Plan,"Pelan, banjir"')
    expect(csv).toContain('Review date,2026-12-03')
    expect(csv).toContain('AI model,test-model')
    expect(csv).toContain('Overall score out of 100,50.0\r\nRating,Developing\r\n')
    expect(csv).toContain('Kawasan “rawan” banjir – Seberang Jaya')
    expect(ALL_ITEMS.every((i) => lines(csv).some((l) => l.startsWith(`${i.id},`)))).toBe(true)
  })
  it('never shows a final score for a pending item, and marks the result provisional', () => {
    const csv = build(ALL_ITEMS.map((i) => score(i.id, i.id === '1.1' ? { status: 'pending', finalScore: null, finalNote: '' } : {})))
    expect(lines(csv).find((l) => l.startsWith('1.1,'))).toMatch(/,1,,Kawasan.*,pending$/)
    expect(csv).toContain('(provisional)')
  })
  it('writes N/A for both scores, but no AI score for a manual review', () => {
    const na = ALL_ITEMS.map((i) => score(i.id, { aiScore: null, finalScore: null, finalIsNa: true }))
    expect(build(na)).toContain(',N/A,N/A,')
    expect(build(na, { ...review, kind: 'manual', modelName: null })).toContain(',,N/A,')
  })
  it('shows no score when nothing is verified', () => {
    const csv = build(ALL_ITEMS.map((i) => score(i.id, { status: 'pending', finalScore: null })))
    expect(csv).toContain('Not scored yet')
    expect(csv).toContain('Not rated yet')
  })
})

describe('actionsCsv', () => {
  it('lists every field and whether the action is confirmed or a draft', () => {
    const a = {
      description: 'Peta, banjir',
      owner: 'Unit',
      deadline: '2027-01-31',
      resources: 'Staf',
      indicator: 'Siap',
      status: 'In progress' as const,
      confirmed: true,
      criteriaAddressed: ['1.2', '4.1'],
      criticalGaps: [
        { code: 'CG1', pending: false },
        { code: 'CG6', pending: true },
      ],
      raisedItems: ['4.1'],
    }
    const rows = lines(actionsCsv(plan, review, [a, { ...a, confirmed: false, deadline: null }]))
    expect(rows).toContain('1,1.2; 4.1,CG1; CG6 (not verified yet),"Peta, banjir",Unit,2027-01-31,Staf,Siap,In progress,Confirmed,4.1')
    expect(rows.find((l) => l.startsWith('2,'))).toContain('Unit,,Staf,Siap,In progress,Draft')
  })
})

describe('csvFilename', () => {
  it('is safe as a file name', () => {
    expect(csvFilename('actions', { ...plan, pbtName: 'Majlis / "Perai"' }, review.id)).toBe('ai-dprt-actions-majlis-perai-2018-1a2b3c4d.csv')
  })
})
