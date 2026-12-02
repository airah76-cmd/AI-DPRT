import type { ReactNode } from 'react'
import type { Score } from '../scoring'
import { scoreLabel } from '../lib/format'

export function ScoreChip({ score }: { score: Score | undefined }) {
  const cls = score === null || score === undefined ? 'na' : `s${score}`
  return <span className={`score ${cls}`}>{scoreLabel(score)}</span>
}

export function Pill({ tone, children }: { tone: 'blue' | 'grey' | 'green' | 'red' | 'orange' | 'amber'; children: ReactNode }) {
  return <span className={`pill ${tone}`}>{children}</span>
}

export function ProgressBar({ value, total }: { value: number; total: number }) {
  const pct = total === 0 ? 0 : Math.round((value / total) * 100)
  return (
    <div className="progress-bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={value} aria-label="Verification progress">
      <div style={{ width: `${pct}%` }} />
    </div>
  )
}

export const Icon = {
  plus: () => (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M8 3v10M3 8h10" />
    </svg>
  ),
  check: () => (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M3 8.5l3 3 7-7" />
    </svg>
  ),
  play: () => (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M5 3l8 5-8 5z" />
    </svg>
  ),
  download: () => (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M8 2v8M4.5 6.5L8 10l3.5-3.5M3 13h10" />
    </svg>
  ),
  close: () => (
    <svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M2 2l8 8M10 2l-8 8" />
    </svg>
  ),
  info: () => (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="10" cy="10" r="8" />
      <path d="M10 9v5M10 6.2v.1" />
    </svg>
  ),
  warn: () => (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M10 2.5l8 14.5H2z" />
      <path d="M10 8v4M10 14.4v.1" />
    </svg>
  ),
}

export function SampleDataNote() {
  return (
    <p className="hint">
      Sample data. Changes are kept only until the page reloads; the database arrives in build step 2 and the real Gemini review in build step 4.
    </p>
  )
}

/** Shown while a page's data loads from the server. */
export function PageLoading({ label }: { label: string }) {
  return (
    <main className="page">
      <p role="status" className="hint">
        {label}
      </p>
    </main>
  )
}

/** Shown when a page's data could not be loaded. `retry` loads it again. */
export function PageLoadError({ what, retry }: { what: string; retry: () => void }) {
  return (
    <main className="page narrow">
      <div role="alert" className="banner warn">
        <Icon.warn />
        <span>
          <strong>Could not load {what}.</strong> Check your connection and try again. If it keeps happening, the database may be
          unavailable.
        </span>
      </div>
      <div className="row">
        <button type="button" className="btn primary" onClick={retry}>
          Try again
        </button>
        <a href="/" className="btn">
          Back to plans
        </a>
      </div>
    </main>
  )
}
