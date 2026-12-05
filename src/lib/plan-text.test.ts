import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { sectionIds, textSections } from './plan-text'

it('splits at markers and keeps text before the first one', () => {
  expect(textSections('Cover\r\n[p.1]\r\nA\r\n\r\nB\r\n [p.2] C')).toEqual([
    { page: null, text: 'Cover' },
    { page: 1, text: 'A\r\n\r\nB' },
    { page: 2, text: 'C' },
  ])
})

it('leaves a marker inside a sentence in the text', () => {
  expect(textSections('[p.1]\nsee [p.9] for more')).toEqual([{ page: 1, text: 'see [p.9] for more' }])
})

it('gives all 17 pages of the seed plan', () => {
  const pages = textSections(readFileSync('seed/seberang-perai.txt', 'utf8')).map((s) => s.page)
  expect(pages).toEqual(Array.from({ length: 17 }, (_, i) => i + 1))
})

describe('sectionIds', () => {
  it('gives page-N to the first section of each page, section-i otherwise', () => {
    const sections = textSections('Cover\n[p.1] one\n[p.2] two\n[p.2] two again')
    expect(sectionIds(sections)).toEqual(['section-0', 'page-1', 'page-2', 'section-3'])
  })
})
