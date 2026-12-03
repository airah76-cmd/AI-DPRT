import { describe, expect, it } from 'vitest'
import { ALL_ITEMS } from '../rubric'
import { draftActionRows, draftScoreRows, realDate } from './draft-rows'
import type { ParsedReview } from './parse-review'

function review(over: Partial<ParsedReview> = {}): ParsedReview {
  return {
    documents_reviewed: [],
    missing_documents: [],
    policy_reference: null,
    criteria: ALL_ITEMS.map((i) => ({ id: i.id, score: 3, quote: '', location: '', linked_agency: null, note: 'n', flags: [] })),
    draft_actions: [],
    ...over,
  }
}
const action = (description: string, criteria_addressed: string[], target_date = '') => ({ description, criteria_addressed, owner: '', indicator: 'i', target_date })

describe('realDate', () => {
  it('keeps real dates only', () => {
    expect(realDate(' 2027-09-30 ')).toBe('2027-09-30')
    for (const t of ['', 'before the next monsoon', '2027-02-30', '2027-13-01', '30/09/2027']) expect(realDate(t)).toBeNull()
  })
})

describe('draftScoreRows', () => {
  it('makes 28 rows with the quote check and flags, keeping N/A as null', () => {
    const r = review()
    Object.assign(r.criteria[0], { score: 2, quote: 'ayat pertama', location: '[p.1]', flags: ['missing-location'] })
    Object.assign(r.criteria[1], { score: 2, quote: 'tiada di sini', location: '[p.1]' })
    r.criteria[2].score = null
    const rows = draftScoreRows(r, '[p.1]\nIni ayat pertama.\n')
    expect(rows).toHaveLength(28)
    expect(rows[0]).toMatchObject({ aiScore: 2, quoteCheck: 'found', aiFlags: ['missing-location'] })
    expect(rows[1]).toMatchObject({ quoteCheck: 'none', quoteCheckNote: 'Quote not found in plan text' })
    expect(rows[2].aiScore).toBeNull()
  })
})

describe('draftActionRows', () => {
  it('puts critical gaps first and otherwise keeps the AI order', () => {
    const r = review({ draft_actions: [action('A', ['1.1']), action('B', ['3.2']), action('C', ['2.2']), action('D', ['1.2', '1.1'])] })
    // 1.2 and 3.2 are critical gaps; 2.2 is a critical item but scored 3.
    for (const c of r.criteria) if (c.id === '1.2' || c.id === '3.2') c.score = 1
    const rows = draftActionRows(r)
    expect(rows.map((x) => x.description)).toEqual(['B', 'D', 'A', 'C'])
    expect(rows.map((x) => x.sortOrder)).toEqual([0, 1, 2, 3])
  })
  it('keeps an action with an unknown item, without the unknown number', () => {
    const [row] = draftActionRows(review({ draft_actions: [action('A', ['9.9', ' 1.1 ', '1.1'], 'soon')] }))
    expect(row).toMatchObject({ criteriaAddressed: ['1.1'], deadline: null, owner: 'to be confirmed by PBT' })
  })
})
