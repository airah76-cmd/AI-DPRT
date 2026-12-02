import { describe, expect, it } from 'vitest'
import { checkQuote, citedPages, findQuote, normalise, splitPages } from './quote-check'

// Dummy plan text in the same layout as seed/seberang-perai.txt.
const PLAN = [
  '[p.1]',
  '1',
  'PERKARA 2: TUJUAN',
  '3. Pelan ini bertujuan untuk menyelaras Arahan MKN No. 20: Dasar dan Mekanisme',
  'Pengurusan Bencana Negara di Seberang Perai',
  '[p.2]',
  '2',
  'peranan Agensi Kerajaan, badan berkanun, pihak swasta dan badan – badan sukarela',
  '“Pemulihan” ertinya proses membaikpulih dan menambahbaik yang',
  '[p.3]',
  '3',
  'bersesuaian terhadap kemudahan dan kehidupan masyarakat',
  'Latihan simulasi banjir diadakan setiap tahun.',
].join('\n')

const pages = splitPages(PLAN)

describe('splitPages', () => {
  it('splits the text at [p.N] markers', () => {
    expect(pages.map((p) => p.page)).toEqual([1, 2, 3])
    expect(pages[0].text).toContain('PERKARA 2')
  })
})

describe('checkQuote', () => {
  it('found: quote is on the cited page, across a line break', () => {
    const r = checkQuote('Arahan MKN No. 20: Dasar dan Mekanisme Pengurusan Bencana Negara', 'Perkara 2 [p.1]', pages)
    expect(r).toEqual({ status: 'found', note: 'Quote found on p.1', foundOnPages: [1] })
  })

  it('found: ignores case, curly quotes and dash spacing', () => {
    expect(checkQuote('"pemulihan" ertinya proses', '[p.2]', pages).status).toBe('found')
    expect(checkQuote('badan-badan sukarela', '[p.2]', pages).status).toBe('found')
  })

  it('found: a quote with "..." needs every part on the page', () => {
    expect(checkQuote('peranan Agensi Kerajaan ... badan sukarela', '[p.2]', pages).status).toBe('found')
  })

  it('found: a quote over a page break counts for either page', () => {
    const q = 'proses membaikpulih dan menambahbaik yang bersesuaian terhadap kemudahan'
    expect(checkQuote(q, '[p.3]', pages)).toMatchObject({ status: 'found', foundOnPages: [2, 3] })
  })

  it('page mismatch: quote is on another page', () => {
    const r = checkQuote('Latihan simulasi banjir diadakan setiap tahun', 'Perkara 9 [p.1]', pages)
    expect(r).toEqual({ status: 'page-mismatch', note: 'Quote found on p.3, cited p.1', foundOnPages: [3] })
  })

  it('page mismatch: quote found but no page cited', () => {
    const r = checkQuote('Latihan simulasi banjir', 'Perkara 9', pages)
    expect(r).toMatchObject({ status: 'page-mismatch', note: 'Quote found on p.3, no page cited' })
  })

  it('not found: quote is not in the plan', () => {
    const r = checkQuote('Pusat pemindahan diperiksa setiap bulan', '[p.2]', pages)
    expect(r).toEqual({ status: 'none', note: 'Quote not found in plan text', foundOnPages: [] })
  })

  it('not found: one part of a "..." quote is missing', () => {
    expect(checkQuote('peranan Agensi Kerajaan ... pusat pemindahan', '[p.2]', pages).status).toBe('none')
  })

  it('none: no quote given', () => {
    expect(checkQuote('', '', pages)).toEqual({ status: 'none', note: 'No quote', foundOnPages: [] })
  })
})

describe('citedPages', () => {
  it('reads [p.N] markers first', () => {
    expect(citedPages('Perkara 5 [p.3], [p.4]')).toEqual([3, 4])
  })
  it('falls back to p. N, page N, ms. N', () => {
    expect(citedPages('Perkara 5, p. 7')).toEqual([7])
    expect(citedPages('page 2')).toEqual([2])
    expect(citedPages('Bahagian III, ms. 12')).toEqual([12])
  })
  it('does not read section numbers as pages', () => {
    expect(citedPages('Perkara 5')).toEqual([])
  })
})

describe('normalise / findQuote', () => {
  it('collapses whitespace and quote styles', () => {
    expect(normalise('  “A”\n  B ’c’ ')).toBe('"a" b \'c\'')
  })
  it('returns no pages for a quote made only of ellipses', () => {
    expect(findQuote('...', pages)).toEqual([])
  })
})
