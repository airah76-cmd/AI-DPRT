import { describe, expect, it } from 'vitest'
import { ALL_ITEMS } from '../rubric'
import {
  POLICY_MAX,
  checkPolicy,
  evidenceOf,
  locationParts,
  missingDocumentsOf,
  resultToSave,
  resultView,
  shownPolicy,
  whoDecided,
  type EvidenceRow,
  type ResultScoreRow,
} from './result-view'

/** Final scores in the Result mockup (mockup/project/Result.dc.html). */
const MOCKUP = [2, 1, 0, 1, 0, 3, 2, 2, 1, 0, 1, 2, 2, 1, 0, 0, 1, 0, 1, 2, 0, 0, 1, 0, 2, 1, 1, 0]

const row = (criterionId: string, finalScore: number | null, more: Partial<ResultScoreRow> = {}): ResultScoreRow => ({
  criterionId,
  aiScore: 4, // deliberately different: must never be used
  finalScore,
  finalIsNa: false,
  status: 'edited',
  linkedAgency: null,
  ...more,
})
const pending = { finalScore: null, status: 'pending' as const }
const mockupRows = (over: Record<string, Partial<ResultScoreRow>> = {}) => ALL_ITEMS.map((item, i) => row(item.id, MOCKUP[i], over[item.id]))

describe('resultView', () => {
  it('gives the mockup result from final scores', () => {
    const v = resultView(mockupRows({ '3.2': { linkedAgency: 'JKM' } }))
    expect(v.progress.complete).toBe(true)
    expect(v.working.overall).toBe(24.1875)
    expect(v.working.rating).toBe('Initial')
    expect(v.working.criticalGaps.map((g) => g.code)).toEqual(['CG1', 'CG3', 'CG6', 'CG7', 'CG8'])
    expect(v.criticalNotGaps).toEqual([
      { id: '2.2', code: 'CG2', score: 2, linkedAgency: null },
      { id: '3.2', code: 'CG4', score: 2, linkedAgency: 'JKM' },
      { id: '3.3', code: 'CG5', score: 2, linkedAgency: null },
    ])
    expect(v.criticalPending).toEqual([])
    expect(resultToSave(v)).toEqual({ overallScore: 24.19, rating: 'Initial' })
  })

  it('changing 4.2 from 0 to 3 changes the score and the gap count', () => {
    const v = resultView(mockupRows({ '4.2': { finalScore: 3 } }))
    expect(v.working.overall).toBeCloseTo(27, 5)
    expect(v.working.criticalGaps).toHaveLength(4)
  })

  it('leaves a pending item out: no AI score, not N/A, not a gap, nothing to save', () => {
    const v = resultView(mockupRows({ '1.2': pending }))
    const d1 = v.working.dimensions[0]
    expect(d1.average).toBe(0.75) // (2 + 0 + 1 + 0) / 4
    expect(v.itemsByDimension[1][1]).toEqual({ id: '1.2', pending: true })
    expect(v.criticalPending).toEqual([{ id: '1.2', code: 'CG1' }])
    expect(v.working.criticalNotApplicable).toEqual([])
    expect(v.working.criticalGaps.some((g) => g.id === '1.2')).toBe(false)
    expect(v.progress.complete).toBe(false)
    expect(resultToSave(v)).toBeNull()
  })

  it('a verified N/A is shown as N/A, not pending', () => {
    const v = resultView(mockupRows({ '3.6': { finalScore: null, finalIsNa: true } }))
    expect(v.itemsByDimension[3][5]).toEqual({ id: '3.6', pending: false, score: null })
    expect(v.working.criticalNotApplicable).toEqual([{ id: '3.6', code: 'CG8' }])
    expect(v.criticalNotGaps.some((i) => i.id === '3.6')).toBe(false)
    expect(v.progress.complete).toBe(true)
  })

  it('with nothing verified, no dimension is scored', () => {
    const v = resultView(ALL_ITEMS.map((i) => row(i.id, null, pending)))
    expect(v.progress.done).toBe(0)
    expect(v.working.dimensions.every((d) => !d.scored)).toBe(true)
    expect(v.criticalPending).toHaveLength(8)
  })
})

describe('missingDocumentsOf', () => {
  it('labels each document by source and lists a shared one once', () => {
    expect(missingDocumentsOf(['Lampiran A–V', 'PTO Banjir', ' '], ['lampiran  a–v ', 'Pelan daerah', 'Pelan daerah'])).toEqual([
      { title: 'Lampiran A–V', source: 'both' },
      { title: 'PTO Banjir', source: 'officer' },
      { title: 'Pelan daerah', source: 'ai' },
    ])
  })
})

describe('policy reference', () => {
  it("falls back to the plan's only until the officer confirms", () => {
    const plan = { policyReference: 'Plan ref' }
    expect(shownPolicy({ aiPolicyReference: 'AI ref', policyConfirmed: false }, plan)).toBe('AI ref')
    expect(shownPolicy({ aiPolicyReference: null, policyConfirmed: false }, plan)).toBe('Plan ref')
    expect(shownPolicy({ aiPolicyReference: null, policyConfirmed: true }, plan)).toBeNull()
  })
  it('trims, and refuses a blank or very long value', () => {
    expect(checkPolicy('  Arahan MKN No. 20 ')).toEqual({ ok: true, value: 'Arahan MKN No. 20' })
    expect(checkPolicy('   ').ok).toBe(false)
    expect(checkPolicy('x'.repeat(POLICY_MAX + 1)).ok).toBe(false)
  })
})

describe('locationParts', () => {
  it('splits section and page', () => {
    expect(locationParts('Perkara 3, p.2')).toEqual({ section: 'Perkara 3', page: 2 })
    expect(locationParts('p.14 · Seksyen 4.1')).toEqual({ section: 'Seksyen 4.1', page: 14 })
    expect(locationParts('Section 5, page 7')).toEqual({ section: 'Section 5', page: 7 })
    expect(locationParts('Pelan dummy, [p.2]')).toEqual({ section: 'Pelan dummy', page: 2 })
  })
  it('has no page when none is given', () => {
    expect(locationParts('Lampiran A')).toEqual({ section: 'Lampiran A', page: null })
    expect(locationParts('')).toEqual({ section: '', page: null })
  })
})

describe('evidenceOf', () => {
  const ev = (criterionId: string, more: Partial<EvidenceRow> = {}): EvidenceRow => ({
    criterionId,
    aiQuote: 'Pasukan tindakan kecemasan',
    aiLocation: 'Perkara 3, p.2',
    quoteCheck: 'found',
    quoteCheckNote: 'Quote found on p.2',
    ...more,
  })
  const critical = ALL_ITEMS.find((i) => i.criticalGap)!.id
  const notCritical = ALL_ITEMS.find((i) => !i.criticalGap)!.id

  it('keeps critical items only', () => {
    expect(Object.keys(evidenceOf([ev(critical), ev(notCritical)]))).toEqual([critical])
  })
  it('gives quote, section and page; no note when the quote was found', () => {
    expect(evidenceOf([ev(critical)])[critical]).toEqual({ quote: 'Pasukan tindakan kecemasan', section: 'Perkara 3', page: 2, checkNote: '' })
  })
  it('passes on the check note when the quote did not match', () => {
    const e = evidenceOf([ev(critical, { quoteCheck: 'page-mismatch', quoteCheckNote: 'Quote found on p.3, cited p.2' })])[critical]
    expect(e.checkNote).toBe('Quote found on p.3, cited p.2')
  })
  it('an empty quote is no evidence, with no note', () => {
    expect(evidenceOf([ev(critical, { aiQuote: '  ', quoteCheck: 'none', quoteCheckNote: 'No quote' })])[critical]).toMatchObject({ quote: '', checkNote: '' })
  })
})

describe('whoDecided', () => {
  const rows = ALL_ITEMS.map((item, i) => ({ criterionId: item.id, status: (i < 20 ? 'accepted' : i < 26 ? 'edited' : 'pending') as 'accepted' | 'edited' | 'pending' }))
  it('counts an AI review', () => {
    expect(whoDecided('ai', rows)).toEqual({ aiDrafted: 28, accepted: 20, changed: 6, pending: 2 })
  })
  it('a manual review has nothing drafted by AI', () => {
    expect(whoDecided('manual', rows).aiDrafted).toBe(0)
  })
  it('ignores rows outside the rubric', () => {
    expect(whoDecided('ai', [...rows, { criterionId: '9.9', status: 'accepted' }])).toEqual({ aiDrafted: 28, accepted: 20, changed: 6, pending: 2 })
  })
})
