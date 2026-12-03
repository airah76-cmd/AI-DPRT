import { useState } from 'react'
import { Link, createFileRoute, notFound, useRouter } from '@tanstack/react-router'
import { Icon, PageLoadError, PageLoading, Pill } from '../components/ui'
import { findItem } from '../rubric'
import { formatScore, type Rating } from '../scoring'
import { POLICY_MAX, checkPolicy, type ItemResult, type MissingDocument } from '../lib/result-view'
import { scoreLabel } from '../lib/format'
import { confirmPolicy, correctPolicy, getResult, type PolicyState, type SavePolicyResult } from '../server/results'

export const Route = createFileRoute('/reviews/$reviewId/result')({
  loader: async ({ params }) => {
    const detail = await getResult({ data: { reviewId: params.reviewId } })
    if (!detail) throw notFound()
    return detail
  },
  // Always loaded fresh: never an older result after a change on Verify, and
  // hovering a link to this page does not save the score.
  preload: false,
  gcTime: 0,
  component: ResultPage,
  pendingComponent: () => <PageLoading label="Loading result…" />,
  errorComponent: ResultError,
  notFoundComponent: ReviewNotFound,
})

function ResultError() {
  const router = useRouter()
  return <PageLoadError what="this result" retry={() => router.invalidate()} />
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

const itemLabel = (i: ItemResult) => (i.pending ? '–' : scoreLabel(i.score))

const SOURCE_LABEL: Record<MissingDocument['source'], string> = {
  officer: 'listed by officer',
  ai: 'found by AI',
  both: 'found by AI and officer',
}

const RATING_STYLE: Record<Rating, { bg: string; fg: string }> = {
  Initial: { bg: 'var(--crit-bg)', fg: 'var(--crit-text)' },
  Developing: { bg: 'var(--warn-bg)', fg: 'var(--warn-text)' },
  Established: { bg: 'var(--accent-soft)', fg: 'var(--accent-dark)' },
  Strong: { bg: 'var(--ok-bg)', fg: 'var(--ok-text)' },
}

function ResultPage() {
  const { reviewId } = Route.useParams()
  const { review, plan, result, missingDocuments, policy } = Route.useLoaderData()
  const { progress: p, working: r, itemsByDimension, criticalNotGaps, criticalPending } = result
  const rs = RATING_STYLE[r.rating]
  const left = p.total - p.done
  // Nothing verified: there is no score to show, not a score of 0.
  const none = p.done === 0

  return (
    <main className="page">
      <nav aria-label="Breadcrumb" className="crumbs">
        <Link to="/">Plans</Link> /{' '}
        <Link to="/plans/$planId" params={{ planId: plan.id }}>
          {plan.pbtName} {plan.year}
        </Link>{' '}
        / Result
      </nav>

      <div className="page-head">
        <div className="titles">
          <h1>Review result</h1>
          <p className="lead">
            {p.complete ? `All ${p.total} sub-criteria verified by the officer` : `Provisional: ${left} of ${p.total} sub-criteria not verified yet`} ·
            rubric {review.rubricVersion} · {review.kind === 'manual' ? 'scored manually' : `prompt ${review.promptVersion}`}
          </p>
        </div>
        <div className="row">
          <button type="button" className="btn" disabled title="Available once CSV export is built">
            <Icon.download />
            Export review CSV
          </button>
          <Link to="/reviews/$reviewId/actions" params={{ reviewId }} className="btn primary">
            Action register →
          </Link>
        </div>
      </div>

      {!p.complete && (
        <div role="note" className="banner warn">
          <Icon.warn />
          <span>
            <strong>Provisional result.</strong> {left} {left === 1 ? 'item is' : 'items are'} not verified yet and not counted, so the score, rating and critical gaps will change. Nothing is saved as the
            final result.{' '}
            <Link to="/reviews/$reviewId/verify" params={{ reviewId }}>
              Continue verifying
            </Link>
          </span>
        </div>
      )}

      <div className="grid-auto" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
        <section className="card" aria-label="Overall score" style={{ gap: 8 }}>
          <span className="hint" style={{ fontWeight: 600 }}>
            Overall score
          </span>
          <span className="big-number">
            {none ? '–' : formatScore(r.overall)}
            <small> / 100</small>
          </span>
        </section>
        <section className="card" aria-label="Rating" style={{ gap: 12 }}>
          <span className="hint" style={{ fontWeight: 600 }}>
            Rating
          </span>
          {none ? (
            <span className="hint">Not rated yet</span>
          ) : (
            <span className="pill" style={{ alignSelf: 'flex-start', background: rs.bg, color: rs.fg, fontSize: 20, fontWeight: 700, padding: '6px 14px' }}>
              {r.rating}
            </span>
          )}
          <div className="rating-scale" aria-hidden="true">
            {(['Initial', 'Developing', 'Established', 'Strong'] as Rating[]).map((k) => (
              <span key={k} className={!none && k === r.rating ? 'on' : ''} style={{ background: RATING_STYLE[k].bg, color: RATING_STYLE[k].fg }}>
                {k === 'Initial' ? 'Initial 0–39' : k === 'Developing' ? 'Dev. 40–59' : k === 'Established' ? 'Est. 60–79' : 'Strong 80+'}
              </span>
            ))}
          </div>
        </section>
        <section className="card" aria-label="Critical gaps count" style={{ gap: 8 }}>
          <span className="hint" style={{ fontWeight: 600 }}>
            Critical gaps
          </span>
          <span className="big-number" style={{ color: r.criticalGaps.length ? 'var(--crit-text)' : criticalPending.length ? undefined : 'var(--ok-text)' }}>
            {r.criticalGaps.length}
            <small> of 8</small>
          </span>
          <span style={{ fontSize: 13, color: 'var(--text-2)' }}>
            {r.criticalGaps.length === 0
              ? criticalPending.length > 0
                ? `No critical gaps found so far; ${criticalPending.length} of 8 critical items not verified yet.`
                : 'No critical gaps, so the cap rule does not apply.'
              : r.capped
                ? `Cap rule applied: the score alone would rate ${r.baseRating}, but with critical gaps the rating can be no higher than Developing.`
                : `Cap rule: rating can be no higher than Developing. Base rating is already ${r.baseRating}, so no change.`}
          </span>
        </section>
      </div>

      <section className="card flush" aria-labelledby="workHead">
        <div className="card-head">
          <h2 id="workHead" style={{ fontSize: 16 }}>
            How the score was calculated
          </h2>
          <span className="hint">Points = (average ÷ 4) × weight · N/A left out · calculated in code, not by the AI{!p.complete && ' · – = not verified yet'}</span>
        </div>
        <div className="table-wrap">
          <table className="data" style={{ minWidth: 720 }}>
            <thead>
              <tr>
                <th>Dimension</th>
                <th>Final scores</th>
                <th className="num">Average</th>
                <th className="num">Weight</th>
                <th className="num">Points</th>
              </tr>
            </thead>
            <tbody>
              {r.dimensions.map((d) => (
                <tr key={d.id}>
                  <td style={{ fontWeight: 600 }}>
                    {d.id}. {d.title}
                  </td>
                  <td className="mono" style={{ color: 'var(--text-2)' }}>
                    {(itemsByDimension[d.id] ?? []).map(itemLabel).join(' ')}
                  </td>
                  <td className="num">{d.scored && d.average !== null ? d.average.toFixed(2) : 'not scored'}</td>
                  <td className="num">{d.weight}</td>
                  <td className="num" style={{ fontWeight: 600 }}>
                    {d.scored ? d.points.toFixed(2) : '—'}
                  </td>
                </tr>
              ))}
              <tr className="total">
                <td colSpan={4}>Overall score{!p.complete && ' (provisional)'}</td>
                <td className="num">{none ? '–' : formatScore(r.overall)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <div className="split">
        <section className="card main" style={{ padding: 20 }} aria-labelledby="cgHead">
          <h2 id="cgHead" style={{ fontSize: 16 }}>
            Critical gaps (critical item scored 0 or 1)
          </h2>
          {r.criticalGaps.length === 0 ? (
            <p className="hint">{criticalPending.length > 0 ? 'None found so far.' : 'None.'}</p>
          ) : (
            <ul className="gap-list">
              {r.criticalGaps.map((g) => (
                <li key={g.id}>
                  <Pill tone="red">{g.code}</Pill>
                  <span style={{ fontWeight: 600 }}>
                    {g.id} {findItem(g.id)?.title}
                  </span>
                  <span className="right">score {g.score}</span>
                </li>
              ))}
            </ul>
          )}
          {criticalNotGaps.length > 0 && (
            <p className="hint">
              Not gaps:{' '}
              {criticalNotGaps.map((i) => `${i.code} (${i.id} scored ${i.score}${i.linkedAgency ? `, linked to ${i.linkedAgency}` : ''})`).join(', ')}.
            </p>
          )}
          {criticalPending.length > 0 && (
            <p className="hint">Not verified yet: {criticalPending.map((i) => `${i.code} (${i.id})`).join(', ')}.</p>
          )}
          {r.criticalNotApplicable.length > 0 && (
            <p className="hint" style={{ color: 'var(--warn-text)', fontWeight: 600 }}>
              Critical items marked N/A (not counted as gaps; check the reason):{' '}
              {r.criticalNotApplicable.map((c) => `${c.code} (${c.id})`).join(', ')}.
            </p>
          )}
        </section>

        <div className="side">
          <PolicyCard key={reviewId} reviewId={reviewId} initial={policy} />

          <section className="card" style={{ padding: 20, gap: 10 }} aria-labelledby="mdHead">
            <h2 id="mdHead" style={{ fontSize: 15 }}>
              Missing documents
            </h2>
            {missingDocuments.length ? (
              <>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.7 }}>
                  {missingDocuments.map((d) => (
                    <li key={d.title}>
                      {d.title} <span className="hint">({SOURCE_LABEL[d.source]})</span>
                    </li>
                  ))}
                </ul>
                <p className="note-warn">Scores may be understated.</p>
              </>
            ) : (
              <p className="hint">None.</p>
            )}
          </section>

          <section className="card" style={{ padding: 20, gap: 6 }} aria-labelledby="scHead">
            <h2 id="scHead" style={{ fontSize: 15 }}>
              Sense check
            </h2>
            <p style={{ fontSize: 14, color: 'var(--text-2)' }}>Earlier manual test of the Seberang Perai plan: 28/100, Initial (rubric v2.6, 26 items).</p>
          </section>
        </div>
      </div>
    </main>
  )
}

function PolicyCard({ reviewId, initial }: { reviewId: string; initial: PolicyState }) {
  const [policy, setPolicy] = useState(initial)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  /** Only a successful save changes what is shown. */
  async function save(run: () => Promise<SavePolicyResult>) {
    setSaving(true)
    setError('')
    try {
      const result = await run()
      if (result.ok) {
        setPolicy(result.policy)
        setEditing(false)
      } else setError(result.error)
    } catch {
      setError('Could not save. Check your connection and try again.')
    }
    setSaving(false)
  }

  function saveCorrection() {
    // Same rule as the server; the server checks again.
    const checked = checkPolicy(draft)
    if (!checked.ok) return setError(checked.error)
    void save(() => correctPolicy({ data: { reviewId, value: checked.value } }))
  }

  function startEditing() {
    setDraft(policy.reference ?? '')
    setError('')
    setEditing(true)
  }

  return (
    <section className="card" style={{ padding: 20, gap: 10 }} aria-labelledby="polHead" aria-busy={saving}>
      <h2 id="polHead" style={{ fontSize: 15 }}>
        Policy reference
      </h2>
      {editing ? (
        <>
          <label className="field">
            Directive the plan cites
            <input value={draft} maxLength={POLICY_MAX} disabled={saving} onChange={(e) => setDraft(e.target.value)} />
          </label>
          <div className="row">
            <button type="button" className="btn primary small" onClick={saveCorrection} disabled={saving}>
              {saving ? 'Saving…' : 'Save'}
            </button>
            <button
              type="button"
              className="btn small"
              disabled={saving}
              onClick={() => {
                setEditing(false)
                setError('')
              }}
            >
              Cancel
            </button>
          </div>
        </>
      ) : (
        <>
          <span>
            {policy.reference ?? 'None found'} {policy.reference && policy.location && <span className="hint">· cited on {policy.location}</span>}
          </span>
          {policy.confirmed ? (
            <div className="row between">
              <span className="done-line">
                <Icon.check /> Confirmed by officer
              </span>
              <button type="button" className="btn ghost small" onClick={startEditing}>
                Correct it
              </button>
            </div>
          ) : (
            <>
              <p className="hint">The app does not judge whether it is current. Please confirm.</p>
              <div className="row">
                <button
                  type="button"
                  className="btn primary small"
                  disabled={saving}
                  onClick={() => void save(() => confirmPolicy({ data: { reviewId, shown: policy.reference } }))}
                >
                  {saving ? 'Saving…' : 'Confirm'}
                </button>
                <button type="button" className="btn small" disabled={saving} onClick={startEditing}>
                  Correct it
                </button>
              </div>
            </>
          )}
        </>
      )}
      {error && (
        <span role="alert" className="error">
          {error}
        </span>
      )}
    </section>
  )
}
