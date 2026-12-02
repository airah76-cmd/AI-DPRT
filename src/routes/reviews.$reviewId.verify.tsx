import { useState } from 'react'
import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { Icon, Pill, ProgressBar, SampleDataNote, ScoreChip } from '../components/ui'
import { DIMENSIONS, findItem } from '../rubric'
import type { Score } from '../scoring'
import { acceptScore, editScore, progress, scoresFor, useStore } from '../data/store'
import type { CriterionScore } from '../data/types'
import { scoreLabel } from '../lib/format'

export const Route = createFileRoute('/reviews/$reviewId/verify')({
  component: VerifyPage,
})

type Filter = 'all' | 'pending' | 'flagged'

function VerifyPage() {
  const { reviewId } = Route.useParams()
  const review = useStore((s) => s.reviews.find((r) => r.id === reviewId))
  const plan = useStore((s) => s.plans.find((p) => p.id === review?.planId))
  const scores = useStore((s) => scoresFor(s, reviewId))
  const [dimId, setDimId] = useState<number>(() => {
    const firstPending = scores.find((s) => s.status === 'pending')
    return firstPending ? Number(firstPending.criterionId.split('.')[0]) : 1
  })
  const [filter, setFilter] = useState<Filter>('all')
  const [editing, setEditing] = useState<string | null>(null)

  if (!review || !plan) throw notFound()

  const p = progress(scores)
  const dim = DIMENSIONS.find((d) => d.id === dimId) ?? DIMENSIONS[0]
  const byId = new Map(scores.map((s) => [s.criterionId, s]))
  const dimIndex = DIMENSIONS.indexOf(dim)
  const prev = DIMENSIONS[dimIndex - 1]
  const next = DIMENSIONS[dimIndex + 1]
  const missingDocs = [...new Set([...plan.missingDocuments, ...review.aiMissingDocuments])]

  const visible = dim.items
    .map((i) => byId.get(i.id))
    .filter((s): s is CriterionScore => !!s)
    .filter((s) => (filter === 'pending' ? s.status === 'pending' : filter === 'flagged' ? s.quoteCheck === 'page-mismatch' : true))

  return (
    <main className="page">
      <nav aria-label="Breadcrumb" className="crumbs">
        <Link to="/">Plans</Link> /{' '}
        <Link to="/plans/$planId" params={{ planId: plan.id }}>
          {plan.pbtName} {plan.year}
        </Link>{' '}
        / Verify
      </nav>

      <div className="page-head">
        <div className="titles">
          <h1>Verify AI scores</h1>
          <p className="lead">Accept each draft, or edit the score and note. Every change is logged.</p>
        </div>
        <Link to="/reviews/$reviewId/result" params={{ reviewId }} className={p.complete ? 'btn primary' : 'btn'}>
          {p.complete ? 'View result →' : 'View result (provisional)'}
        </Link>
      </div>

      <section className="card" style={{ padding: '16px 20px', gap: 10 }} aria-label="Progress">
        <div className="row between" style={{ fontSize: 14 }}>
          <strong>
            {p.done} of {p.total} verified
          </strong>
          <span style={{ color: 'var(--muted)' }}>
            {p.complete ? 'Review complete' : `${p.total - p.done} pending · the review is complete when all ${p.total} are verified`}
          </span>
        </div>
        <ProgressBar value={p.done} total={p.total} />
      </section>

      {(missingDocs.length > 0 || review.aiPolicyReference) && (
        <div role="note" className="banner warn">
          <Icon.warn />
          <span>
            {missingDocs.length > 0 && (
              <>
                <strong>Missing documents:</strong> {missingDocs.join(', ')} are referred to but not provided. Scores may be understated.{' '}
              </>
            )}
            {review.aiPolicyReference && (
              <>
                <strong>Policy reference found:</strong> {review.aiPolicyReference}
                {review.policyConfirmed ? ' (confirmed).' : ' — confirm it on the result page.'}
              </>
            )}
          </span>
        </div>
      )}

      <div className="split">
        <nav aria-label="Dimensions" className="dim-nav" style={{ flex: '1 1 240px', minWidth: 0 }}>
          {DIMENSIONS.map((d) => {
            const done = d.items.filter((i) => byId.get(i.id)?.status !== 'pending').length
            return (
              <button
                key={d.id}
                type="button"
                className={d.id === dim.id ? 'active' : ''}
                aria-current={d.id === dim.id ? 'true' : undefined}
                onClick={() => {
                  setDimId(d.id)
                  setEditing(null)
                }}
              >
                <span>
                  {d.id}. {d.shortTitle}
                </span>
                <span className="count">
                  {done}/{d.items.length}
                </span>
              </button>
            )
          })}
        </nav>

        <div className="main">
          <div className="row between">
            <h2 style={{ fontSize: 20, fontWeight: 700 }}>
              {dim.id}. {dim.title} <span style={{ fontWeight: 500, color: 'var(--muted)', fontSize: 15 }}>· weight {dim.weight}%</span>
            </h2>
            <div role="group" aria-label="Filter" className="filters">
              {(['all', 'pending', 'flagged'] as Filter[]).map((f) => (
                <button key={f} type="button" className={filter === f ? 'on' : ''} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                  {f === 'all' ? 'All' : f === 'pending' ? 'Pending' : 'Flagged'}
                </button>
              ))}
            </div>
          </div>

          {visible.length === 0 && <p className="hint">Nothing to show for this filter in this dimension.</p>}

          {visible.map((s) => (
            <CriterionCard
              key={s.criterionId}
              s={s}
              isEditing={editing === s.criterionId}
              onEdit={() => setEditing(s.criterionId)}
              onCancel={() => setEditing(null)}
              onAccept={() => acceptScore(reviewId, s.criterionId)}
              onSave={(score, note) => {
                editScore(reviewId, s.criterionId, score, note)
                setEditing(null)
              }}
            />
          ))}

          <div className="row between">
            {prev ? (
              <button type="button" className="btn" onClick={() => setDimId(prev.id)}>
                ← {prev.id}. {prev.shortTitle}
              </button>
            ) : (
              <span />
            )}
            {next ? (
              <button type="button" className="btn primary" onClick={() => setDimId(next.id)}>
                {next.id}. {next.shortTitle} →
              </button>
            ) : (
              <Link to="/reviews/$reviewId/result" params={{ reviewId }} className="btn primary">
                View result →
              </Link>
            )}
          </div>
        </div>
      </div>
      <SampleDataNote />
    </main>
  )
}

function CriterionCard({
  s,
  isEditing,
  onEdit,
  onCancel,
  onAccept,
  onSave,
}: {
  s: CriterionScore
  isEditing: boolean
  onEdit: () => void
  onCancel: () => void
  onAccept: () => void
  onSave: (score: Score, note: string) => void
}) {
  const item = findItem(s.criterionId)!
  const headingId = `h-${s.criterionId}`
  const cls = isEditing ? 'card selected' : s.status === 'pending' ? 'card' : 'card done'
  return (
    <article className={cls} style={{ padding: 20, gap: 12 }} aria-labelledby={headingId}>
      <div className="row between" style={{ alignItems: 'flex-start' }}>
        <div className="stack tight" style={{ minWidth: 0, gap: 6 }}>
          <div className="row" style={{ gap: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--muted)' }}>{item.id}</span>
            <h3 id={headingId}>{item.title}</h3>
            {item.criticalGap && <Pill tone="red">Critical · {item.criticalGap}</Pill>}
            {s.linkedAgency && <Pill tone="grey">Linked to {s.linkedAgency}</Pill>}
          </div>
          <span className="hint">4 looks like: {item.fourLooksLike}</span>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <span className="hint">AI score</span>
          <ScoreChip score={s.aiScore} />
        </div>
      </div>

      {s.aiQuote && (
        <blockquote lang="ms" className="quote">
          “{s.aiQuote}”
        </blockquote>
      )}
      <div className="row" style={{ gap: '8px 16px', fontSize: 13 }}>
        <span style={{ color: 'var(--text-2)' }}>
          <strong>Location:</strong> {s.aiLocation}
        </span>
        <Pill tone={s.quoteCheck === 'found' ? 'green' : s.quoteCheck === 'page-mismatch' ? 'orange' : 'grey'}>{s.quoteCheckNote}</Pill>
      </div>
      <p style={{ fontSize: 14, color: 'var(--text-2)' }}>
        <strong style={{ color: 'var(--text)' }}>AI note:</strong> {s.aiNote}
      </p>

      {isEditing ? (
        <EditForm s={s} onCancel={onCancel} onSave={onSave} />
      ) : s.status === 'pending' ? (
        <div className="card-actions">
          <button type="button" className="btn primary" onClick={onAccept}>
            <Icon.check />
            Accept {scoreLabel(s.aiScore)}
          </button>
          <button type="button" className="btn" onClick={onEdit}>
            Edit score or note
          </button>
        </div>
      ) : (
        <div className="card-actions" style={{ justifyContent: 'space-between' }}>
          <span className="done-line">
            <Icon.check />
            {s.status === 'edited'
              ? `Edited to ${scoreLabel(s.finalScore)} by officer · logged`
              : `Accepted ${scoreLabel(s.finalScore)} · logged`}
          </span>
          <button type="button" className="btn ghost small" onClick={onEdit}>
            Change
          </button>
        </div>
      )}
      {s.status === 'edited' && !isEditing && (
        <p style={{ fontSize: 14 }}>
          <strong>Officer note:</strong> {s.finalNote}
        </p>
      )}
    </article>
  )
}

const OPTIONS: { label: string; value: Score }[] = [
  { label: '0', value: 0 },
  { label: '1', value: 1 },
  { label: '2', value: 2 },
  { label: '3', value: 3 },
  { label: '4', value: 4 },
  { label: 'N/A', value: null },
]

function EditForm({ s, onCancel, onSave }: { s: CriterionScore; onCancel: () => void; onSave: (score: Score, note: string) => void }) {
  const start = s.status === 'pending' ? s.aiScore : (s.finalScore ?? null)
  const [score, setScore] = useState<Score>(start)
  const [note, setNote] = useState(s.status === 'edited' ? s.finalNote : '')
  const [error, setError] = useState('')
  const name = `score-${s.criterionId}`

  function save() {
    if (!note.trim()) {
      setError(score === null ? 'Explain why this item cannot apply.' : 'Add a note explaining your score.')
      return
    }
    onSave(score, note.trim())
  }

  return (
    <div className="card-actions" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 12 }}>
      <fieldset className="score-picker">
        <legend>Your score</legend>
        {OPTIONS.map((o) => (
          <label key={o.label} className={score === o.value ? 'on' : ''}>
            <input type="radio" name={name} checked={score === o.value} onChange={() => setScore(o.value)} />
            {o.label}
          </label>
        ))}
      </fieldset>
      <label className="field">
        Your note (reason)
        <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        {error && <span className="error">{error}</span>}
      </label>
      <div className="row">
        <button type="button" className="btn primary" onClick={save}>
          Save change
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  )
}
