// Ticket 06: is the AI's quote really in the plan, on the page it cites?
// The plan text marks each page with a line "[p.N]" (scripts/pdf-to-text.ts).
// Result: found / page-mismatch / none, plus a short note for the Verify
// screen. Ticket 07 saves these to criterion_scores.quote_check(_note).
import '@tanstack/react-start/server-only'

export type QuoteCheckStatus = 'found' | 'page-mismatch' | 'none'

export type QuoteCheckResult = {
  status: QuoteCheckStatus
  note: string
  /** Pages the quote was found on (empty when not found). */
  foundOnPages: number[]
}

export type Page = { page: number; text: string }

/** Splits plan text at its [p.N] marker lines. Text before the first marker is ignored. */
export function splitPages(planText: string): Page[] {
  const pages: Page[] = []
  let current: Page | null = null
  for (const line of planText.split(/\r?\n/)) {
    const m = /^\s*\[p\.(\d+)\]\s*$/.exec(line)
    if (m) {
      current = { page: Number(m[1]), text: '' }
      pages.push(current)
    } else if (current) {
      current.text += line + '\n'
    }
  }
  return pages
}

/**
 * Makes text comparable despite PDF extraction: line breaks and spacing, case,
 * curly versus straight quote marks, and dash styles ("badan – badan" vs
 * "badan-badan") are ignored.
 */
export function normalise(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[‘’‚‛′`]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/[‐-―−]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/ ?- ?/g, '-')
    .trim()
}

/** Page numbers cited in a location, e.g. "Perkara 5 [p.3]" -> [3]. Also reads "p. 3", "page 3", "ms. 3", "halaman 3". */
export function citedPages(location: string): number[] {
  const bracketed = [...location.matchAll(/\[p\.\s*(\d+)\]/gi)].map((m) => Number(m[1]))
  if (bracketed.length) return bracketed
  return [...location.matchAll(/\b(?:p|pp|page|ms|muka surat|halaman)\.?\s*(\d+)/gi)].map((m) => Number(m[1]))
}

/**
 * Pages the quote appears on. A quote may skip words with "..." or "…"; every
 * part must then be on the same page. A quote that runs over a page break is
 * found on both pages.
 */
export function findQuote(quote: string, pages: Page[]): number[] {
  const parts = quote
    .split(/\.{3}|…/)
    .map(normalise)
    .map((p) => p.replace(/^["']+|["']+$/g, '').trim())
    .filter((p) => p !== '')
  if (parts.length === 0) return []

  // Each page starts with its printed page number on a line of its own; drop it
  // so a quote running over a page break is not split by that number.
  const texts = pages.map((p) => normalise(p.text.replace(/^\s*\d+\s*\n/, '')))
  const hasAll = (text: string) => parts.every((p) => text.includes(p))

  const single = pages.filter((_, i) => hasAll(texts[i])).map((p) => p.page)
  if (single.length) return single

  const spanning = new Set<number>()
  for (let i = 0; i + 1 < pages.length; i++) {
    if (hasAll(`${texts[i]} ${texts[i + 1]}`)) {
      spanning.add(pages[i].page)
      spanning.add(pages[i + 1].page)
    }
  }
  return [...spanning]
}

const pageList = (pages: number[]) => pages.map((p) => `p.${p}`).join(', ')

export function checkQuote(quote: string, location: string, pages: Page[]): QuoteCheckResult {
  if (quote.trim() === '') return { status: 'none', note: 'No quote', foundOnPages: [] }

  const found = findQuote(quote, pages)
  if (found.length === 0) return { status: 'none', note: 'Quote not found in plan text', foundOnPages: [] }

  const cited = citedPages(location)
  if (cited.some((p) => found.includes(p))) {
    return { status: 'found', note: `Quote found on ${pageList(found)}`, foundOnPages: found }
  }
  const citedText = cited.length ? `cited ${pageList(cited)}` : 'no page cited'
  return { status: 'page-mismatch', note: `Quote found on ${pageList(found)}, ${citedText}`, foundOnPages: found }
}
