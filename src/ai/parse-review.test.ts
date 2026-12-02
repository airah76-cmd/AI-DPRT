import { describe, expect, it } from 'vitest'
import { ALL_ITEMS } from '../rubric'
import sample from './fixtures/valid-reply.json'
import { flagsFor, parseReview, wordCount } from './parse-review'

type Reply = typeof sample
const clone = (): Reply => structuredClone(sample)
const raw = (r: unknown) => JSON.stringify(r)
const item = (r: Reply, id: string) => r.criteria.find((c) => c.id === id)!

describe('parseReview', () => {
  it('accepts a valid reply: 28 items in rubric order, no flags', () => {
    const res = parseReview(raw(sample))
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.review.criteria.map((c) => c.id)).toEqual(ALL_ITEMS.map((i) => i.id))
    expect(res.review.criteria.every((c) => c.flags.length === 0)).toBe(true)
    expect(res.review.policy_reference).toBe('Arahan MKN No. 20')
    expect(res.review.draft_actions).toHaveLength(1)
  })

  it('puts items back in rubric order when the reply lists them out of order', () => {
    const r = clone()
    r.criteria.reverse()
    const res = parseReview(raw(r))
    expect(res.ok && res.review.criteria.map((c) => c.id)).toEqual(ALL_ITEMS.map((i) => i.id))
  })

  it('rejects invalid JSON', () => {
    const res = parseReview('{"criteria": [')
    expect(res).toEqual({ ok: false, error: 'The reply is not valid JSON.' })
  })

  it('rejects a reply with the wrong shape', () => {
    const r = clone() as unknown as Record<string, unknown>
    delete r.documents_reviewed
    const res = parseReview(raw(r))
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.error).toContain('documents_reviewed')
  })

  it('rejects a score outside 0–4', () => {
    const r = clone()
    item(r, '1.1').score = 5
    expect(parseReview(raw(r)).ok).toBe(false)
  })

  it('rejects a missing id and names it', () => {
    const r = clone()
    r.criteria = r.criteria.filter((c) => c.id !== '3.2')
    const res = parseReview(raw(r))
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.error).toContain('missing ids: 3.2')
  })

  it('rejects an extra id and names it', () => {
    const r = clone()
    r.criteria.push({ ...item(r, '1.1'), id: '7.1' })
    const res = parseReview(raw(r))
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.error).toContain('unknown ids: 7.1')
  })

  it('rejects a repeated id', () => {
    const r = clone()
    r.criteria = r.criteria.map((c) => (c.id === '1.2' ? { ...c, id: '1.1' } : c))
    const res = parseReview(raw(r))
    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.error).toContain('repeated ids: 1.1')
      expect(res.error).toContain('missing ids: 1.2')
    }
  })

  it('rejects more than 10 draft actions', () => {
    const r = clone()
    r.draft_actions = Array.from({ length: 11 }, () => r.draft_actions[0])
    expect(parseReview(raw(r)).ok).toBe(false)
  })

  it('keeps an item with a long quote and flags it, without changing it', () => {
    const r = clone()
    const long = Array.from({ length: 26 }, (_, i) => `kata${i}`).join(' ')
    item(r, '2.1').quote = long
    const res = parseReview(raw(r))
    expect(res.ok).toBe(true)
    if (!res.ok) return
    const c = res.review.criteria.find((x) => x.id === '2.1')!
    expect(c.flags).toEqual(['quote-too-long'])
    expect(c.quote).toBe(long)
    expect(c.score).toBe(2)
  })

  it('flags a score of 1 or more with no quote and no location, and keeps the score', () => {
    const r = clone()
    Object.assign(item(r, '3.1'), { score: 3, quote: '', location: '' })
    const res = parseReview(raw(r))
    expect(res.ok).toBe(true)
    if (!res.ok) return
    const c = res.review.criteria.find((x) => x.id === '3.1')!
    expect(c.flags).toEqual(['missing-quote', 'missing-location'])
    expect(c.score).toBe(3)
  })
})

describe('flagsFor', () => {
  const base = { id: '1.1', quote: '', location: '', linked_agency: null, note: '' }

  it('does not ask for a quote when the score is 0 or N/A', () => {
    expect(flagsFor({ ...base, score: 0 })).toEqual([])
    expect(flagsFor({ ...base, score: null })).toEqual([])
  })

  it('accepts exactly 25 words and flags 26', () => {
    const words = (n: number) => Array.from({ length: n }, () => 'w').join(' ')
    expect(flagsFor({ ...base, score: 1, quote: words(25), location: '[p.1]' })).toEqual([])
    expect(flagsFor({ ...base, score: 1, quote: words(26), location: '[p.1]' })).toEqual(['quote-too-long'])
  })

  it('treats a blank location as missing', () => {
    expect(flagsFor({ ...base, score: 2, quote: 'ada', location: '   ' })).toEqual(['missing-location'])
  })
})

describe('wordCount', () => {
  it('counts words across line breaks and extra spaces', () => {
    expect(wordCount('  satu  dua\ntiga ')).toBe(3)
    expect(wordCount('')).toBe(0)
  })
})
