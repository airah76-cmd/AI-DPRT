import { useEffect, useRef, useState } from 'react'
import { Link, createFileRoute, notFound, useNavigate } from '@tanstack/react-router'
import { Icon, Pill, SampleDataNote } from '../components/ui'
import { calculate, formatScore } from '../scoring'
import { RUBRIC_VERSION } from '../rubric'
import { createSampleAiReview, progress, reviewsFor, scoreMap, scoresFor, useStore } from '../data/store'
import { countPages, formatDate } from '../lib/format'

export const Route = createFileRoute('/plans/$planId')({
  component: PlanDetailPage,
})

function PlanDetailPage() {
  const { planId } = Route.useParams()
  const navigate = useNavigate()
  const plan = useStore((s) => s.plans.find((p) => p.id === planId))
  const reviews = useStore((s) =>
    reviewsFor(s, planId).map((r, i, all) => {
      const scores = scoresFor(s, r.id)
      const p = progress(scores)
      return { review: r, run: all.length - i, p, result: p.complete ? calculate(scoreMap(scores)) : null, scores }
    }),
  )
  const [running, setRunning] = useState(false)
  const [pct, setPct] = useState(0)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current)
  }, [])

  // When the simulated run reaches 100%, create the draft review and open it for verification.
  useEffect(() => {
    if (!running || pct < 100) return
    if (timer.current) clearInterval(timer.current)
    setRunning(false)
    const id = createSampleAiReview(planId)
    navigate({ to: '/reviews/$reviewId/verify', params: { reviewId: id } })
  }, [running, pct, planId, navigate])

  if (!plan) throw notFound()
  const pages = countPages(plan.planText)

  // Repeat-run check: how many AI scores differ between the two latest runs.
  let diff: number | null = null
  if (reviews.length >= 2) {
    const [a, b] = reviews
    const bMap = new Map(b.scores.map((x) => [x.criterionId, x.aiScore]))
    diff = a.scores.filter((x) => bMap.get(x.criterionId) !== x.aiScore).length
  }

  function runAiReview() {
    // Simulated run. Build step 4 replaces this with the real Gemini server function.
    setRunning(true)
    setPct(0)
    timer.current = setInterval(() => setPct((v) => Math.min(100, v + 10)), 200)
  }

  return (
    <main className="page">
      <nav aria-label="Breadcrumb" className="crumbs">
        <Link to="/">Plans</Link> / {plan.pbtName} {plan.year}
      </nav>
      <div className="page-head">
        <div className="titles">
          <span className="eyebrow">
            {plan.pbtName} · {plan.year}
          </span>
          <h1>{plan.title}</h1>
        </div>
      </div>

      <div className="split">
        <div className="main">
          <section className="card" aria-labelledby="runHead">
            <h2 id="runHead">Start a review</h2>
            <p style={{ color: 'var(--text-2)' }}>
              The AI drafts a score, quote, page and note for each of the 28 sub-criteria. You then verify every item. Nothing is accepted
              automatically.
            </p>
            <dl className="grid-auto" style={{ margin: 0, gap: 12, fontSize: 13 }}>
              <div style={{ background: 'var(--bg)', borderRadius: 8, padding: '10px 12px' }}>
                <dt style={{ color: 'var(--muted)' }}>Rubric</dt>
                <dd style={{ margin: '2px 0 0', fontWeight: 600 }}>{RUBRIC_VERSION} · 28 items · 8 CGs</dd>
              </div>
              <div style={{ background: 'var(--bg)', borderRadius: 8, padding: '10px 12px' }}>
                <dt style={{ color: 'var(--muted)' }}>Prompt</dt>
                <dd style={{ margin: '2px 0 0', fontWeight: 600 }}>review-v1</dd>
              </div>
              <div style={{ background: 'var(--bg)', borderRadius: 8, padding: '10px 12px' }}>
                <dt style={{ color: 'var(--muted)' }}>Model</dt>
                <dd style={{ margin: '2px 0 0', fontWeight: 600 }}>Sample for now (Gemini in step 4)</dd>
              </div>
            </dl>
            <div className="row">
              <button type="button" className="btn primary" onClick={runAiReview} disabled={running}>
                <Icon.play />
                {running ? 'Running…' : 'Run AI review'}
              </button>
              <button type="button" className="btn" disabled title="Arrives in build step 3">
                Score manually (step 3)
              </button>
            </div>
            {running && (
              <div role="status" className="stack tight" style={{ border: '1px dashed #bcd3f0', background: '#f3f7fd', borderRadius: 8, padding: '12px 14px' }}>
                <div className="row between" style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent-dark)' }}>
                  <span>Reading {pages.count || 'the'} pages and drafting scores…</span>
                  <span>{pct}%</span>
                </div>
                <div className="progress-bar" style={{ height: 6 }}>
                  <div style={{ width: `${pct}%` }} />
                </div>
                <span className="hint">Simulated with sample data. The real Gemini review is retried once if its reply does not match the schema.</span>
              </div>
            )}
          </section>

          <section className="card flush" aria-labelledby="revHead">
            <div className="card-head">
              <h2 id="revHead" style={{ fontSize: 16 }}>
                Reviews of this plan
              </h2>
              {diff !== null && (
                <span className="hint">
                  Repeat-run check: <strong style={{ color: 'var(--text)' }}>{diff} of 28 AI scores differ</strong> between the last two runs
                </span>
              )}
            </div>
            {reviews.length === 0 ? (
              <p className="hint" style={{ padding: 20 }}>
                No reviews yet. Run the AI review to start.
              </p>
            ) : (
              <div className="table-wrap">
                <table className="data" style={{ minWidth: 640 }}>
                  <thead>
                    <tr>
                      <th>Run</th>
                      <th>Date</th>
                      <th>Versions</th>
                      <th>Status</th>
                      <th>Result</th>
                      <th>
                        <span className="sr-only">Open</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {reviews.map(({ review, run, p, result }) => (
                      <tr key={review.id}>
                        <td style={{ fontWeight: 600 }}>#{run} · AI</td>
                        <td>{formatDate(review.createdAt)}</td>
                        <td style={{ color: 'var(--muted)' }}>
                          {review.rubricVersion} · {review.promptVersion}
                        </td>
                        <td>
                          {p.complete ? (
                            <Pill tone="green">Complete</Pill>
                          ) : (
                            <Pill tone="blue">
                              Verifying · {p.done} of {p.total}
                            </Pill>
                          )}
                        </td>
                        <td>{result ? `${formatScore(result.overall)} · ${result.rating}` : <span style={{ color: 'var(--muted)' }}>Provisional</span>}</td>
                        <td>
                          {p.complete ? (
                            <Link to="/reviews/$reviewId/result" params={{ reviewId: review.id }} style={{ fontWeight: 600 }}>
                              View result
                            </Link>
                          ) : (
                            <Link to="/reviews/$reviewId/verify" params={{ reviewId: review.id }} style={{ fontWeight: 600 }}>
                              Continue
                            </Link>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <aside className="side" aria-label="Plan summary">
          <section className="card" style={{ padding: 20 }} aria-labelledby="missHead">
            <h2 id="missHead" style={{ fontSize: 15 }}>
              Documents not provided
            </h2>
            {plan.missingDocuments.length ? (
              <>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.7 }}>
                  {plan.missingDocuments.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
                <p className="note-warn">Scores may be understated.</p>
              </>
            ) : (
              <p className="hint">None listed.</p>
            )}
          </section>
          <section className="card" style={{ padding: 20, gap: 10 }} aria-labelledby="textHead">
            <h2 id="textHead" style={{ fontSize: 15 }}>
              Plan text
            </h2>
            <span style={{ fontSize: 14 }}>{pages.count ? `${pages.count} page markers · [p.${pages.first}] to [p.${pages.last}]` : 'No page markers'}</span>
            <pre
              style={{ margin: 0, maxHeight: 200, overflow: 'auto', background: 'var(--bg)', borderRadius: 8, padding: 10, fontSize: 12, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}
            >
              {plan.planText}
            </pre>
          </section>
        </aside>
      </div>
      <SampleDataNote />
    </main>
  )
}
