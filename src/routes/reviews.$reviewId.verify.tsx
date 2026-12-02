import { useState } from 'react'
import { Link, createFileRoute, notFound, useRouter } from '@tanstack/react-router'
import { Icon, PageLoadError, PageLoading, Pill, ProgressBar, ScoreChip } from '../components/ui'
import { DIMENSIONS, findItem } from '../rubric'
import type { Score } from '../scoring'
import { scoreLabel } from '../lib/format'
import { progressOf } from '../lib/review-summary'
import { NOTE_MAX, checkEdit } from '../lib/score-rules'
import { getReview, type ReviewDetail, type VerifyScore } from '../server/reviews'
import { acceptScore, editScore, type SaveScoreResult } from '../server/scores'

export const Route = createFileRoute('/reviews/$reviewId/verify')({
  loader: async ({ params }) => {
    const detail = await getReview({ data: { reviewId: params.reviewId } })
    if (!detail) throw notFound()
    return detail
  },
  component: VerifyPage,
  pendingComponent: () => <PageLoading label="Loading review…" />,
  errorComponent: VerifyError,
  notFoundComponent: ReviewNotFound,
})

function VerifyError() {
  const router = useRouter()
  return <PageLoadError what="this review" retry={() => router.invalidate()} />
}

function ReviewNotFound() {
  return (
    <main className="page narrow">
      <nav aria-label="Breadcrumb" className="crumbs">
        <Link to="/">Plans</Link> / Not found
      </nav>
      <h1>Review not found</h1>
      <p className="lead">There is no review at this address. Open it from its plan instead.</p>
      <div>
        <Link to="/" className="btn primary">
          Back to plans
        </Link>
      </div>
    </main>
  )
}

type Filter = 'all' | 'pending' | 'flagged'

/** Why an item is flagged: a page mismatch, or the checks listed in ai_flags (ticket 06). */
function flagReasons(s: VerifyScore): string[] {
  return [...(s.quoteCheck === 'page-mismatch' ? [s.quoteCheckNote || 'Quote found on a different page'] : []), ...s.aiFlags]
}

/** The officer's final score for display: N/A when final_is_na. */
const finalOf = (s: VerifyScore): Score => (s.finalIsNa ? null : s.finalScore)

function VerifyPage() {
  const { reviewId } = Route.useParams()
  const detail = Route.useLoaderData()
  // Keyed by review: the saved rows replace these as each save comes back.
  return <VerifyScreen key={reviewId} detail={detail} />
}

function VerifyScreen({ detail }: { detail: ReviewDetail }) {
  const { review, plan, missingDocuments } = detail
  const reviewId = review.id
  const manual = review.kind === 'manual'
  const [scores, setScores] = useState(detail.scores)
  const [dimId, setDimId] = useState<number>(() => {
    const firstPending = detail.scores.find((s) => s.status === 'pending')
    return firstPending ? Number(firstPending.criterionId.split('.')[0]) : 1
  })
  const [filter, setFilter] = useState<Filter>('all')
  const [editing, setEditing] = useState<string | null>(null)

  const p = progressOf(scores)
  const dim = DIMENSIONS.find((d) => d.id === dimId) ?? DIMENSIONS[0]
  const byId = new Map(scores.map((s) => [s.criterionId, s]))
  const dimIndex = DIMENSIONS.indexOf(dim)
  const prev = DIMENSIONS[dimIndex - 1]
  const next = DIMENSIONS[dimIndex + 1]

  const visible = dim.items
    .map((i) => byId.get(i.id))
    .filter((s): s is VerifyScore => !!s)
    .filter((s) => (filter === 'pending' ? s.status === 'pending' : filter === 'flagged' ? flagReasons(s).length > 0 : true))

  /** Runs a save; only a successful save changes what the card shows. */
  async function save(run: () => Promise<SaveScoreResult>): Promise<string | null> {
    try {
      const result = await run()
      if (!result.ok) return result.error
      setScores((all) => all.map((s) => (s.criterionId === result.score.criterionId ? result.score : s)))
      setEditing(null)
      return null
    } catch {
      return 'Could not save. Check your connection and try again.'
    }
  }

  const goTo = (id: number) => {
    setDimId(id)
    setEditing(null)
  }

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
          <h1>{manual ? 'Score manually' : 'Verify AI scores'}</h1>
          <p className="lead">
            {manual
              ? 'Enter a score and a note for each item. Every change is logged.'
              : 'Accept each draft, or edit the score and note. Every change is logged.'}
          </p>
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

      {(missingDocuments.length > 0 || review.policyReference) && (
        <div role="note" className="banner warn">
          <Icon.warn />
          <span>
            {missingDocuments.length > 0 && (
              <>
                <strong>Missing documents:</strong> {missingDocuments.join(', ')} are referred to but not provided. Scores may be understated.{' '}
              </>
            )}
            {review.policyReference && (
              <>
                <strong>Policy reference found:</strong> {review.policyReference}
                {review.policyConfirmed ? ' (confirmed).' : ' — confirm it on the result page.'}
              </>
            )}
          </span>
        </div>
      )}

      <div className="split">
        <nav aria-label="Dimensions" className="dim-nav" style={{ flex: '1 1 240px', minWidth: 0 }}>
          {DIMENSIONS.map((d) => {
            const done = d.items.filter((i) => (byId.get(i.id)?.status ?? 'pending') !== 'pending').length
            return (
              <button
                key={d.id}
                type="button"
                className={d.id === dim.id ? 'active' : ''}
                aria-current={d.id === dim.id ? 'true' : undefined}
                onClick={() => goTo(d.id)}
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
              manual={manual}
              isEditing={editing === s.criterionId}
              onEdit={() => setEditing(s.criterionId)}
              onCancel={() => setEditing(null)}
              onAccept={() => save(() => acceptScore({ data: { reviewId, criterionId: s.criterionId } }))}
              onSave={(score, note) => save(() => editScore({ data: { reviewId, criterionId: s.criterionId, score, note } }))}
            />
          ))}

          <div className="row between">
            {prev ? (
              <button type="button" className="btn" onClick={() => goTo(prev.id)}>
                ← {prev.id}. {prev.shortTitle}
              </button>
            ) : (
              <span />
            )}
            {next ? (
              <button type="button" className="btn primary" onClick={() => goTo(next.id)}>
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
    </main>
  )
}

function CriterionCard({
  s,
  manual,
  isEditing,
  onEdit,
  onCancel,
  onAccept,
  onSave,
}: {
  s: VerifyScore
  manual: boolean
  isEditing: boolean
  onEdit: () => void
  onCancel: () => void
  /** Resolves to an error message, or null when saved. */
  onAccept: () => Promise<string | null>
  onSave: (score: Score, note: string) => Promise<string | null>
}) {
  const item = findItem(s.criterionId)!
  const headingId = `h-${s.criterionId}`
  const cls = isEditing ? 'card selected' : s.status === 'pending' ? 'card' : 'card done'
  const flags = flagReasons(s)
  const [accepting, setAccepting] = useState(false)
  const [acceptError, setAcceptError] = useState('')

  async function accept() {
    setAccepting(true)
    setAcceptError('')
    const error = await onAccept()
    setAccepting(false)
    if (error) setAcceptError(error)
  }

  return (
    <article className={cls} style={{ padding: 20, gap: 12 }} aria-labelledby={headingId} aria-busy={accepting}>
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
        {!manual && (
          <div className="row" style={{ gap: 8 }}>
            <span className="hint">AI score</span>
            <ScoreChip score={s.aiScore} />
          </div>
        )}
      </div>

      {!manual && (
        <>
          {s.aiQuote && (
            <blockquote lang="ms" className="quote">
              “{s.aiQuote}”
            </blockquote>
          )}
          <div className="row" style={{ gap: '8px 16px', fontSize: 13 }}>
            <span style={{ color: 'var(--text-2)' }}>
              <strong>Location:</strong> {s.aiLocation}
            </span>
            {s.quoteCheckNote && (
              <Pill tone={s.quoteCheck === 'found' ? 'green' : s.quoteCheck === 'page-mismatch' ? 'orange' : 'grey'}>{s.quoteCheckNote}</Pill>
            )}
          </div>
          <p style={{ fontSize: 14, color: 'var(--text-2)' }}>
            <strong style={{ color: 'var(--text)' }}>AI note:</strong> {s.aiNote}
          </p>
        </>
      )}

      {flags.length > 0 && (
        <div className="note-warn" style={{ fontSize: 14 }}>
          <strong>Flagged:</strong>
          <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
            {flags.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      )}

      {isEditing ? (
        <EditForm s={s} manual={manual} onCancel={onCancel} onSave={onSave} />
      ) : s.status === 'pending' ? (
        <div className="card-actions" style={{ flexWrap: 'wrap' }}>
          {manual ? (
            <button type="button" className="btn primary" onClick={onEdit}>
              Enter score and note
            </button>
          ) : (
            <>
              <button type="button" className="btn primary" onClick={accept} disabled={accepting}>
                <Icon.check />
                {accepting ? 'Saving…' : `Accept ${scoreLabel(s.aiScore)}`}
              </button>
              <button type="button" className="btn" onClick={onEdit} disabled={accepting}>
                Edit score or note
              </button>
            </>
          )}
          {acceptError && (
            <span role="alert" className="error">
              {acceptError}
            </span>
          )}
        </div>
      ) : (
        <div className="card-actions" style={{ justifyContent: 'space-between' }}>
          <span className="done-line">
            <Icon.check />
            {s.status === 'edited'
              ? manual
                ? `Scored ${scoreLabel(finalOf(s))} by officer · logged`
                : `Edited to ${scoreLabel(finalOf(s))} by officer · logged`
              : `Accepted ${scoreLabel(finalOf(s))} · logged`}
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

function EditForm({
  s,
  manual,
  onCancel,
  onSave,
}: {
  s: VerifyScore
  manual: boolean
  onCancel: () => void
  onSave: (score: Score, note: string) => Promise<string | null>
}) {
  // Start from the officer's saved score; for a pending AI item, from the AI score;
  // for a pending manual item, nothing is chosen yet.
  const start: Score | undefined = s.status !== 'pending' ? finalOf(s) : manual ? undefined : s.aiScore
  const [score, setScore] = useState<Score | undefined>(start)
  const [note, setNote] = useState(s.status === 'edited' ? s.finalNote : '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const name = `score-${s.criterionId}`

  async function save() {
    if (score === undefined) {
      setError('Choose a score, or N/A.')
      return
    }
    // Same rule as the server; the server checks again.
    const checked = checkEdit(score, note)
    if (!checked.ok) {
      setError(checked.error)
      return
    }
    setSaving(true)
    setError('')
    const failed = await onSave(score, checked.note)
    // On success the card closes; on failure keep the form and show why.
    if (failed) {
      setSaving(false)
      setError(failed)
    }
  }

  return (
    <div className="card-actions" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 12 }}>
      <fieldset className="score-picker" disabled={saving}>
        <legend>Your score</legend>
        {OPTIONS.map((o) => (
          <label key={o.label} className={score === o.value ? 'on' : ''}>
            <input type="radio" name={name} checked={score === o.value} onChange={() => setScore(o.value)} />
            {o.label}
          </label>
        ))}
      </fieldset>
      <label className="field">
        {score === null ? 'Why this item cannot apply' : 'Your note (reason)'}
        <textarea rows={3} value={note} maxLength={NOTE_MAX} disabled={saving} onChange={(e) => setNote(e.target.value)} />
        {error && (
          <span role="alert" className="error">
            {error}
          </span>
        )}
      </label>
      <div className="row">
        <button type="button" className="btn primary" onClick={save} disabled={saving} aria-busy={saving}>
          {saving ? 'Saving…' : manual && s.status === 'pending' ? 'Save score' : 'Save change'}
        </button>
        <button type="button" className="btn" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
      </div>
    </div>
  )
}
