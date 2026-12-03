// Ticket 10: the checks behind scripts/quality-check.ts. Pure: no database, no
// network, so they can be unit-tested (quality-rules.test.ts).
import { checkQuote, citedPages, type Page } from '../src/ai/quote-check.ts'

/** The Neon compute endpoint of the `dev` branch. Not a secret. If Neon gives dev a new endpoint, update it here. */
export const DEV_ENDPOINT = 'ep-divine-block-bisetiz3'

/** True only when the connection string points at the dev branch. Anything else is refused. */
export function isDevDatabase(url: string | undefined): boolean {
  try {
    const endpoint = new URL(url ?? '').hostname.split('.')[0]
    return endpoint === DEV_ENDPOINT || endpoint === `${DEV_ENDPOINT}-pooler`
  } catch {
    return false
  }
}

/** Picks up to `size` items at random. The same seed gives the same sample. */
export function sample<T>(items: T[], size: number, seed: number): T[] {
  // mulberry32: a small, well-known random number generator that takes a seed.
  let state = seed >>> 0
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), state | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const pool = [...items]
  const picked: T[] = []
  while (picked.length < size && pool.length > 0) picked.push(...pool.splice(Math.floor(random() * pool.length), 1))
  return picked
}

/**
 * Stricter than the Verify screen's badge: every page the AI cites must be a
 * page the quote is on, not just one of them.
 */
export function quoteIsExact(quote: string, location: string, pages: Page[]): { ok: boolean; note: string } {
  const check = checkQuote(quote, location, pages)
  if (check.status !== 'found') return { ok: false, note: check.note }
  const wrong = citedPages(location).filter((p) => !check.foundOnPages.includes(p))
  if (wrong.length) return { ok: false, note: `${check.note}, but ${wrong.map((p) => `p.${p}`).join(', ')} also cited` }
  return { ok: true, note: check.note }
}

type ScoreById = Record<string, number | null>

/** Items whose score differs between two runs (null = N/A). */
export function changedScores(first: ScoreById, second: ScoreById): { id: string; first: number | null; second: number | null }[] {
  return Object.keys(first)
    .filter((id) => first[id] !== second[id])
    .map((id) => ({ id, first: first[id], second: second[id] }))
}

/** The seed plan refers to 22 annexes, Lampiran A to V. */
export const ANNEXES = [...'ABCDEFGHIJKLMNOPQRSTUV']

const OPEN = `["'“‘(]*`
const CLOSE = `["'”’)]*`
const WORD = `(?:[Ll]ampiran|LAMPIRAN|[Aa]nnex(?:es)?|[Aa]ppendi(?:x|ces))`
const TO = `(?:[-‐‑–—]|to|until|through|hingga|sehingga|ke|sampai)`
const AND = `(?:,\\s*(?:dan|and)|,|;|&|/|dan|and)`
const LETTER = `(?:${WORD}\\s+)?${OPEN}([A-Z])\\b${CLOSE}`
const LIST = new RegExp(`${WORD}:?\\s+${OPEN}[A-Z]\\b${CLOSE}(?:\\s*(?:${TO}|${AND})\\s*(?:${WORD}\\s+)?${OPEN}[A-Z]\\b${CLOSE})*`, 'g')
const STEP = new RegExp(`(?:(${TO})|${AND})?\\s*${LETTER}`, 'g')

/** Which of Lampiran A–V are not named in the missing-documents list. Reads lists ("A, B dan C") and ranges ("A–V", "A hingga V"). */
export function annexesNotFlagged(missingDocuments: string[]): string[] {
  const named = new Set<string>()
  for (const text of missingDocuments) {
    for (const [list] of text.matchAll(LIST)) {
      const letters = list.replace(new RegExp(`^${WORD}:?\\s+`), '')
      let previous = ''
      for (const [, range, letter] of letters.matchAll(STEP)) {
        if (range && previous) {
          for (let c = previous.charCodeAt(0); c <= letter.charCodeAt(0); c++) named.add(String.fromCharCode(c))
        }
        named.add(letter)
        previous = letter
      }
    }
  }
  return ANNEXES.filter((a) => !named.has(a))
}
