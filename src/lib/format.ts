import type { Score } from '../scoring'

export const scoreLabel = (s: Score | undefined) => (s === undefined ? '—' : s === null ? 'N/A' : String(s))

export function formatDate(iso: string) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function countPages(text: string) {
  const pages = [...text.matchAll(/\[p\.(\d+)\]/g)].map((m) => Number(m[1]))
  if (pages.length === 0) return { count: 0, first: 0, last: 0 }
  return { count: new Set(pages).size, first: Math.min(...pages), last: Math.max(...pages) }
}

/** Asks the browser to save a CSV file made by the server (src/lib/csv.ts). */
export function downloadText(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  // Later, so the browser has started the download first.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
