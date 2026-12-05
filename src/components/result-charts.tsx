// Ticket 14: charts for the Result screen, drawn in plain SVG (no chart library).
// They only draw numbers that scoring.ts has already worked out.
import type { DimensionWorking } from '../scoring'

/** Share of a dimension's weight it earned, 0–100. Null when not scored (every item N/A). */
export function weightShare(d: DimensionWorking): number | null {
  if (!d.scored || d.weight === 0) return null
  return (d.points / d.weight) * 100
}

/** Semicircle filled to `score` out of 100. `score` null = nothing verified yet. */
export function ScoreGauge({ score, label, color }: { score: number | null; label: string; color: string }) {
  const filled = score === null ? 0 : Math.max(0, Math.min(100, score))
  const arc = 'M 20 110 A 90 90 0 0 1 200 110'
  return (
    <svg viewBox="0 0 220 124" className="gauge" role="img" aria-label={score === null ? 'Overall score: not scored yet' : `Overall score ${label} out of 100`}>
      <path d={arc} fill="none" stroke="var(--border-soft)" strokeWidth="18" />
      {filled > 0 && <path d={arc} fill="none" stroke={color} strokeWidth="18" pathLength={100} strokeDasharray={`${filled} 100`} />}
      <text x="110" y="96" textAnchor="middle" className="gauge-number">
        {score === null ? '–' : label}
      </text>
      <text x="110" y="118" textAnchor="middle" className="gauge-unit">
        out of 100
      </text>
    </svg>
  )
}

const CX = 150
const CY = 128
const R = 92

function point(i: number, n: number, pct: number): [number, number] {
  const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n
  const r = (R * pct) / 100
  return [CX + r * Math.cos(angle), CY + r * Math.sin(angle)]
}

const poly = (pts: [number, number][]) => pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')

/**
 * Radar of each dimension's points as a share of its weight. The SVG is hidden
 * from screen readers; the list under it carries the same numbers.
 */
export function DimensionRadar({ dimensions }: { dimensions: DimensionWorking[] }) {
  const n = dimensions.length
  const shares = dimensions.map((d) => weightShare(d) ?? 0)
  return (
    <svg viewBox="0 0 300 256" className="radar" aria-hidden="true">
      {[25, 50, 75, 100].map((ring) => (
        <polygon key={ring} points={poly(dimensions.map((_, i) => point(i, n, ring)))} fill="none" stroke="var(--border)" strokeWidth="1" />
      ))}
      {dimensions.map((d, i) => {
        const [x, y] = point(i, n, 100)
        return <line key={d.id} x1={CX} y1={CY} x2={x} y2={y} stroke="var(--border)" strokeWidth="1" />
      })}
      <polygon points={poly(shares.map((s, i) => point(i, n, s)))} fill="var(--accent)" fillOpacity="0.18" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" />
      {shares.map((s, i) => {
        const [x, y] = point(i, n, s)
        return <circle key={i} cx={x} cy={y} r="3.5" fill="var(--accent)" />
      })}
      {dimensions.map((d, i) => {
        const [x, y] = point(i, n, 118)
        return (
          <text key={d.id} x={x} y={y} textAnchor="middle" dominantBaseline="middle" className="radar-label">
            {d.id}
          </text>
        )
      })}
    </svg>
  )
}
