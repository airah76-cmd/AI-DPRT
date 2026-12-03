import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { textSections } from './plan-text'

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
