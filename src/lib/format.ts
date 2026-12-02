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

/** Builds a CSV file and asks the browser to save it. */
export function downloadCsv(filename: string, header: string[], rows: (string | number | null | undefined)[][]) {
  const cell = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')
  // BOM so Excel opens Malay characters and dashes correctly.
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
