import { useState } from 'react'
import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { Icon, Pill, SampleDataNote } from '../components/ui'
import { DIMENSIONS, RUBRIC_VERSION, findItem } from '../rubric'
import { calculate, formatScore, type Rating } from '../scoring'
import { confirmPolicy, progress, scoreMap, scoresFor, useStore } from '../data/store'
import { downloadCsv, scoreLabel } from '../lib/format'

export const Route = createFileRoute('/reviews/$reviewId/result')({
  component: ResultPage,
})

const RATING_STYLE: Record<Rating, { bg: string; fg: string }> = {
  Initial: { bg: 'var(--crit-bg)', fg: 'var(--crit-text)' },
  Developing: { bg: 'var(--warn-bg)', fg: 'var(--warn-text)' },
  Established: { bg: 'var(--accent-soft)', fg: 'var(--accent-dark)' },
  Strong: { bg: 'var(--ok-bg)', fg: 'var(--ok-text)' },
}

function ResultPage() {
  const { reviewId } = Route.useParams()
  const review = useStore((s) => s.reviews.find((r) => r.id === reviewId))
  const plan = useStore((s) => s.plans.find((p) => p.id === review?.planId))
  const scores = useStore((s) => scoresFor(s, reviewId))
  const [editingPolicy, setEditingPolicy] = useState(false)
  const [policyDraft, setPolicyDraft] = useState('')

  if (!review || !plan) throw notFound()

  const p = progress(scores)
  const r = calculate(scoreMap(scores))
  const notGaps = DIMENSIONS.flatMap((d) => d.items).filter((i) => i.criticalGap && !r.criticalGaps.some((g) => g.id === i.id))
  const missingDocs = [...new Set([...plan.missingDocuments, ...review.aiMissingDocuments])]
  const rs = RATING_STYLE[r.rating]

  function exportCsv() {
    downloadCsv(
      `ai-dprt-review-${plan!.id}-${reviewId}.csv`,
      ['criterion_id', 'sub_criterion', 'critical_gap_code', 'ai_score', 'ai_quote', 'ai_location', 'ai_note', 'linked_agency', 'final_score', 'final_note', 'status'],
      scores.map((s) => {
        const item = findItem(s.criterionId)!
        return [s.criterionId, item.title, item.criticalGap ?? '', scoreLabel(s.aiScore), s.aiQuote, s.aiLocation, s.aiNote, s.linkedAgency ?? '', s.status === 'pending' ? '' : scoreLabel(s.finalScore), s.finalNote, s.status]
      }),
    )
  }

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
            {p.complete ? `All ${p.total} sub-criteria verified by the officer` : `Provisional: ${p.total - p.done} of ${p.total} still use the AI draft score`} ·
            rubric {RUBRIC_VERSION} · prompt {review.promptVersion}
          </p>
        </div>
        <div className="row">
          <button type="button" className="btn" onClick={exportCsv}>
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
            <strong>Provisional result.</strong> {p.total - p.done} items are not verified yet.{' '}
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
            {formatScore(r.overall)}
            <small> / 100</small>
          </span>
        </section>
        <section className="card" aria-label="Rating" style={{ gap: 12 }}>
          <span className="hint" style={{ fontWeight: 600 }}>
            Rating
          </span>
          <span className="pill" style={{ alignSelf: 'flex-start', background: rs.bg, color: rs.fg, fontSize: 20, fontWeight: 700, padding: '6px 14px' }}>
            {r.rating}
          </span>
          <div className="rating-scale" aria-hidden="true">
            {(['Initial', 'Developing', 'Established', 'Strong'] as Rating[]).map((k) => (
              <span key={k} className={k === r.rating ? 'on' : ''} style={{ background: RATING_STYLE[k].bg, color: RATING_STYLE[k].fg }}>
                {k === 'Initial' ? 'Initial 0–39' : k === 'Developing' ? 'Dev. 40–59' : k === 'Established' ? 'Est. 60–79' : 'Strong 80+'}
              </span>
            ))}
          </div>
        </section>
        <section className="card" aria-label="Critical gaps count" style={{ gap: 8 }}>
          <span className="hint" style={{ fontWeight: 600 }}>
            Critical gaps
          </span>
          <span className="big-number" style={{ color: r.criticalGaps.length ? 'var(--crit-text)' : 'var(--ok-text)' }}>
            {r.criticalGaps.length}
            <small> of 8</small>
          </span>
          <span style={{ fontSize: 13, color: 'var(--text-2)' }}>
            {r.criticalGaps.length === 0
              ? 'No critical gaps, so the cap rule does not apply.'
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
          <span className="hint">Points = (average ÷ 4) × weight · N/A left out · calculated in code, not by the AI</span>
        </div>
        <div className="table-wrap">
          <table className="data" style={{ minWidth: 720 }}>
            <thead>
              <tr>
                <th>Dimension</th>
                <th>Scores</th>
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
                    {d.scores.map((x) => scoreLabel(x)).join(' ')}
                  </td>
                  <td className="num">{d.scored && d.average !== null ? d.average.toFixed(2) : 'not scored'}</td>
                  <td className="num">{d.weight}</td>
                  <td className="num" style={{ fontWeight: 600 }}>
                    {d.scored ? d.points.toFixed(2) : '—'}
                  </td>
                </tr>
              ))}
              <tr className="total">
                <td colSpan={4}>Overall score</td>
                <td className="num">{formatScore(r.overall)}</td>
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
            <p className="hint">None.</p>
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
          {notGaps.length > 0 && (
            <p className="hint">
              Not gaps:{' '}
              {notGaps.map((i) => `${i.criticalGap} (${i.id} scored ${scoreLabel(scoreMap(scores)[i.id])})`).join(', ')}.
            </p>
          )}
          {r.criticalNotApplicable.length > 0 && (
            <p className="hint" style={{ color: 'var(--warn-text)', fontWeight: 600 }}>
              Critical items marked N/A (not counted as gaps; check the reason):{' '}
              {r.criticalNotApplicable.map((c) => `${c.code} (${c.id})`).join(', ')}.
            </p>
          )}
        </section>

        <div className="side">
          <section className="card" style={{ padding: 20, gap: 10 }} aria-labelledby="polHead">
            <h2 id="polHead" style={{ fontSize: 15 }}>
              Policy reference
            </h2>
            {editingPolicy ? (
              <>
                <label className="field">
                  Directive the plan cites
                  <input value={policyDraft} onChange={(e) => setPolicyDraft(e.target.value)} />
                </label>
                <div className="row">
                  <button
                    type="button"
                    className="btn primary small"
                    onClick={() => {
                      if (policyDraft.trim()) confirmPolicy(reviewId, policyDraft.trim())
                      setEditingPolicy(false)
                    }}
                  >
                    Save
                  </button>
                  <button type="button" className="btn small" onClick={() => setEditingPolicy(false)}>
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <>
                <span>
                  {review.aiPolicyReference ?? 'None found'}{' '}
                  {review.policyReferenceLocation && <span className="hint">· cited on {review.policyReferenceLocation}</span>}
                </span>
                {review.policyConfirmed ? (
                  <span className="done-line">
                    <Icon.check /> Confirmed by officer
                  </span>
                ) : (
                  <>
                    <p className="hint">The app does not judge whether it is current. Please confirm.</p>
                    <div className="row">
                      <button type="button" className="btn primary small" onClick={() => confirmPolicy(reviewId, review.aiPolicyReference ?? '')}>
                        Confirm
                      </button>
                      <button
                        type="button"
                        className="btn small"
                        onClick={() => {
                          setPolicyDraft(review.aiPolicyReference ?? '')
                          setEditingPolicy(true)
                        }}
                      >
                        Correct it
                      </button>
                    </div>
                  </>
                )}
              </>
            )}
          </section>

          <section className="card" style={{ padding: 20, gap: 10 }} aria-labelledby="mdHead">
            <h2 id="mdHead" style={{ fontSize: 15 }}>
              Missing documents
            </h2>
            {missingDocs.length ? (
              <>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.7 }}>
                  {missingDocs.map((d) => (
                    <li key={d}>{d}</li>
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
      <SampleDataNote />
    </main>
  )
}
