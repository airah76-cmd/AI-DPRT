import { describe, expect, it } from 'vitest'
import { ANNEXES, DEV_ENDPOINT, annexesNotFlagged, changedScores, isDevDatabase, quoteIsExact, sample } from './quality-rules'

describe('isDevDatabase', () => {
  it('accepts the dev branch, pooled or direct', () => {
    expect(isDevDatabase(`postgresql://u:p@${DEV_ENDPOINT}-pooler.x.neon.tech/db`)).toBe(true)
    expect(isDevDatabase(`postgresql://u:p@${DEV_ENDPOINT}.x.neon.tech/db`)).toBe(true)
  })
  it('refuses everything else', () => {
    expect(isDevDatabase('postgresql://u:p@ep-other-branch-pooler.x.neon.tech/db')).toBe(false)
    expect(isDevDatabase(`postgresql://${DEV_ENDPOINT}:p@ep-other.x.neon.tech/${DEV_ENDPOINT}`)).toBe(false)
    expect(isDevDatabase('not a url')).toBe(false)
    expect(isDevDatabase('')).toBe(false)
    expect(isDevDatabase(undefined)).toBe(false)
  })
})

describe('sample', () => {
  const items = Array.from({ length: 28 }, (_, i) => i)
  it('picks different items, and the same ones for the same seed', () => {
    const picked = sample(items, 10, 7)
    expect(new Set(picked).size).toBe(10)
    expect(sample(items, 10, 7)).toEqual(picked)
    expect(sample(items, 10, 8)).not.toEqual(picked)
    expect(items).toHaveLength(28)
  })
  it('returns everything when there are too few', () => {
    expect(sample([1, 2, 3], 10, 1).sort()).toEqual([1, 2, 3])
  })
})

describe('quoteIsExact', () => {
  const pages = [
    { page: 1, text: 'Jawatankuasa Pengurusan Bencana Daerah\n' },
    { page: 2, text: 'Pusat pemindahan mangsa banjir\n' },
  ]
  it('passes the right quote on the right page', () => {
    expect(quoteIsExact('pusat pemindahan', 'Perkara 2 [p.2]', pages).ok).toBe(true)
  })
  it('fails a wrong page, an extra wrong page, no page, and a quote that is not there', () => {
    expect(quoteIsExact('pusat pemindahan', '[p.1]', pages).ok).toBe(false)
    expect(quoteIsExact('pusat pemindahan', '[p.1] [p.2]', pages).ok).toBe(false)
    expect(quoteIsExact('pusat pemindahan', 'Perkara 2', pages).ok).toBe(false)
    expect(quoteIsExact('tidak wujud', '[p.2]', pages).ok).toBe(false)
    expect(quoteIsExact('', '[p.2]', pages).ok).toBe(false)
  })
})

describe('changedScores', () => {
  it('lists changes, treating N/A as different from 0', () => {
    expect(changedScores({ a: 1, b: null, c: 2 }, { a: 1, b: 0, c: 3 })).toEqual([
      { id: 'b', first: null, second: 0 },
      { id: 'c', first: 2, second: 3 },
    ])
  })
})

describe('annexesNotFlagged', () => {
  it.each([
    'Lampiran A–V',
    'Lampiran A - V',
    'Lampiran A hingga Lampiran V',
    'Lampiran (A to V)',
    'Annexes A to V (referred to in the plan)',
    'Lampiran "A" hingga "V"',
    'Lampiran A-M dan Lampiran N-V',
    'Lampiran: A hingga V',
    `Lampiran ${ANNEXES.join(', ')}`,
    `Lampiran ${ANNEXES.slice(0, -1).join(', ')} dan V`,
  ])('accepts %s', (text) => {
    expect(annexesNotFlagged([text])).toEqual([])
  })
  it('accepts one entry per annex, with titles', () => {
    expect(annexesNotFlagged(ANNEXES.map((a) => `Lampiran ${a} - Senarai agensi`))).toEqual([])
  })
  it('names the ones left out', () => {
    expect(annexesNotFlagged(['Lampiran A–C', 'Lampiran E: Carta', 'Lampiran F–V'])).toEqual(['D'])
    expect(annexesNotFlagged(['Pelan bencana daerah', 'Lampiran'])).toEqual(ANNEXES)
    expect(annexesNotFlagged([])).toEqual(ANNEXES)
  })
  it('does not read a title as a range', () => {
    expect(annexesNotFlagged(['Lampiran A - Vaksin'])).toEqual(ANNEXES.slice(1))
  })
})
