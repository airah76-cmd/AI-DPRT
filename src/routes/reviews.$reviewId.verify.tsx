import { useEffect, useRef, useState } from 'react'
import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { ReviewNotFound } from '../components/plan-pages'
import { Field, focusFirstInvalid } from '../components/Field'
import { BusyButton, LiveStatus, Notice, PageLoadError, PageLoading, SaveError } from '../components/states'
import { Icon, Pill, ProgressBar, ScoreChip } from '../components/ui'
import { DIMENSIONS, findItem } from '../rubric'
import type { Score } from '../scoring'
import { flagReasons } from '../lib/ai-flags'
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
  head: () => ({ meta: [{ title: 'Verify scores — AI-DPRT' }] }),
  component: VerifyPage,
  pendingComponent: () => <PageLoading label="Loading review…" />,
  errorComponent: () => <PageLoadError what="this review" />,
  notFoundComponent: ReviewNotFound,
})

type Filter = 'all' | 'pending' | 'flagged'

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
  const [said, setSaid] = useState('')
  const dimHeading = useRef<HTMLHeadingElement>(null)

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
      setEditing((open) => (open === result.score.criterionId ? null : open))
      setSaid(`${result.score.criterionId} saved as ${scoreLabel(finalOf(result.score))}.`)
      return null
    } catch {
      return 'Could not save. Check your connection and try again.'
    }
  }

  const goTo = (id: number) => {
    setDimId(id)
    setEditing(null)
  }
  /** From the buttons under the cards: start reading the next dimension at its top. */
  const step = (id: number) => {
    goTo(id)
    dimHeading.current?.focus()
    dimHeading.current?.scrollIntoView({ block: 'start' })
  }

  return (
    <main className="page" style={{ gap: 20 }}>
      <nav aria-label="Breadcrumb" className="crumbs">
        <Link to="/">Plans</Link> /{' '}
        <Link to="/plans/$planId" params={{ planId: plan.id }}>
          {plan.pbtName} {plan.year}
        </Link>{' '}
        / Review #{review.number} / Verify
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
            {p.complete ? 'Review complete' : `${p.total - p.done} pending · review is complete when all ${p.total} are verified`}
          </span>
        </div>
        <ProgressBar value={p.done} total={p.total} />
        <LiveStatus>{said && `${said} ${p.done} of ${p.total} verified.`}</LiveStatus>
      </section>

      {(missingDocuments.length > 0 || review.policyReference) && (
        <Notice tone="warn">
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
        </Notice>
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
            <h2 ref={dimHeading} tabIndex={-1} style={{ fontSize: 20, fontWeight: 700 }}>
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

          {visible.length === 0 && <p role="status" className="hint">Nothing to show for this filter in this dimension.</p>}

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
              <button type="button" className="btn" onClick={() => step(prev.id)}>
                ← {prev.id}. {prev.shortTitle}
              </button>
            ) : (
              <span />
            )}
            {next ? (
              <button type="button" className="btn primary" onClick={() => step(next.id)}>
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
  const cardRef = useRef<HTMLElement>(null)
  // The card's buttons change after Accept, Edit, Save and Cancel. The keyboard
  // follows, but only when it was in this card.
  const shown = `${isEditing}/${s.status}`
  const before = useRef(shown)
  useEffect(() => {
    if (before.current === shown) return
    before.current = shown
    const active = document.activeElement
    if (active && active !== document.body && !cardRef.current?.contains(active)) return
    const find = (selector: string) => cardRef.current?.querySelector<HTMLElement>(selector)
    if (isEditing) (find('input:checked') ?? find('input'))?.focus()
    else find('[data-card-action]')?.focus()
  }, [shown, isEditing])

  async function accept() {
    setAccepting(true)
    setAcceptError('')
    const error = await onAccept()
    setAccepting(false)
    if (error) setAcceptError(error)
  }

  return (
    <article ref={cardRef} className={cls} style={{ padding: 20, gap: 12 }} aria-labelledby={headingId} aria-busy={accepting}>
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
              <Pill tone={s.quoteCheck === 'found' ? 'green' : s.quoteCheck === 'page-mismatch' || s.aiQuote.trim() !== '' ? 'orange' : 'grey'}>{s.quoteCheckNote}</Pill>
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
            <button type="button" className="btn primary" data-card-action onClick={onEdit}>
              Enter score and note
            </button>
          ) : (
            <>
              <BusyButton className="btn primary" data-card-action onClick={() => void accept()} busy={accepting} busyLabel="Saving…" icon={<Icon.check />}>
                {`Accept ${scoreLabel(s.aiScore)}`}
              </BusyButton>
              <button type="button" className="btn" onClick={onEdit} disabled={accepting}>
                Edit score or note
              </button>
            </>
          )}
          <SaveError>{acceptError}</SaveError>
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
          <button type="button" className="btn ghost small" data-card-action aria-label={`Change ${item.id}`} onClick={onEdit}>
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
  const [noteError, setNoteError] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const name = `score-${s.criterionId}`
  const formRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (noteError) focusFirstInvalid(formRef.current)
  }, [noteError])

  async function save() {
    setError('')
    setNoteError('')
    if (score === undefined) {
      setError('Choose a score, or N/A.')
      return
    }
    // Same rule as the server; the server checks again.
    const checked = checkEdit(score, note)
    if (!checked.ok) {
      setNoteError(checked.error)
      return
    }
    setSaving(true)
    const failed = await onSave(score, checked.note)
    // On success the card closes; on failure keep the form and show why.
    if (failed) {
      setSaving(false)
      setError(failed)
    }
  }

  return (
    <div ref={formRef} className="card-actions" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 12 }}>
      <fieldset className="score-picker" disabled={saving}>
        <legend>Your score</legend>
        {OPTIONS.map((o) => (
          <label key={o.label} className={score === o.value ? 'on' : ''}>
            <input type="radio" name={name} checked={score === o.value} onChange={() => setScore(o.value)} />
            {o.label}
          </label>
        ))}
      </fieldset>
      <Field
        label={score === null ? 'Why this item cannot apply' : manual ? 'Your note (reason)' : 'Your note (reason for change)'}
        error={noteError}
      >
        {(control) => <textarea {...control} rows={3} value={note} maxLength={NOTE_MAX} disabled={saving} onChange={(e) => setNote(e.target.value)} />}
      </Field>
      <SaveError>{error}</SaveError>
      <div className="row">
        <BusyButton className="btn primary" onClick={() => void save()} busy={saving} busyLabel="Saving…">
          {manual && s.status === 'pending' ? 'Save score' : 'Save change'}
        </BusyButton>
        <button type="button" className="btn" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
      </div>
    </div>
  )
}
