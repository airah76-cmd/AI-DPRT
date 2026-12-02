import { useState } from 'react'
import { Link, createFileRoute, notFound, useNavigate, useRouter } from '@tanstack/react-router'
import { createManualReview } from '../server/reviews'
import { Icon, PageLoadError, PageLoading, Pill } from '../components/ui'
import { formatScore } from '../scoring'
import { RUBRIC_VERSION } from '../rubric'
import { countPages, formatDate } from '../lib/format'
import { getPlan } from '../server/plans'

export const Route = createFileRoute('/plans/$planId')({
  loader: async ({ params }) => {
    const detail = await getPlan({ data: { planId: params.planId } })
    if (!detail) throw notFound()
    return detail
  },
  component: PlanDetailPage,
  pendingComponent: () => <PageLoading label="Loading plan…" />,
  errorComponent: PlanError,
  notFoundComponent: PlanNotFound,
})

function PlanError() {
  const router = useRouter()
  return <PageLoadError what="this plan" retry={() => router.invalidate()} />
}

function PlanNotFound() {
  return (
    <main className="page narrow">
      <nav aria-label="Breadcrumb" className="crumbs">
        <Link to="/">Plans</Link> / Not found
      </nav>
      <h1>Plan not found</h1>
      <p className="lead">There is no plan at this address. Check the link, or open the plan from the plans list.</p>
      <div>
        <Link to="/" className="btn primary">
          Back to plans
        </Link>
      </div>
    </main>
  )
}

/** Creates a manual review (or reopens the unfinished one) and opens Verify. */
function ScoreManuallyButton({ planId }: { planId: string }) {
  const navigate = useNavigate()
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState('')

  async function start() {
    setStarting(true)
    setError('')
    try {
      const result = await createManualReview({ data: { planId } })
      if (!result.ok) {
        setError(result.error)
        setStarting(false)
        return
      }
      await navigate({ to: '/reviews/$reviewId/verify', params: { reviewId: result.reviewId } })
    } catch {
      setError('Could not start the manual review. Check your connection and try again.')
      setStarting(false)
    }
  }

  return (
    <>
      <button type="button" className="btn" onClick={start} disabled={starting} aria-busy={starting}>
        {starting ? 'Starting…' : 'Score manually'}
      </button>
      {error && (
        <span role="alert" className="error">
          {error}
        </span>
      )}
    </>
  )
}

function PlanDetailPage() {
  const { plan, reviews, repeatRunDiff } = Route.useLoaderData()
  const pages = countPages(plan.planText)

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
              {/* Paused until the Gemini review is connected (ticket 07). */}
              <button type="button" className="btn primary" disabled title="Arrives in build step 4">
                <Icon.play />
                Run AI review (step 4)
              </button>
              <ScoreManuallyButton planId={plan.id} />
            </div>
          </section>

          <section className="card flush" aria-labelledby="revHead">
            <div className="card-head">
              <h2 id="revHead" style={{ fontSize: 16 }}>
                Reviews of this plan
              </h2>
              {repeatRunDiff !== null && (
                <span className="hint">
                  Repeat-run check: <strong style={{ color: 'var(--text)' }}>{repeatRunDiff} of 28 AI scores differ</strong> between the last
                  two runs
                </span>
              )}
            </div>
            {reviews.length === 0 ? (
              <p className="hint" style={{ padding: 20 }}>
                No reviews yet.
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
                    {reviews.map((review, i) => (
                      <tr key={review.id}>
                        <td style={{ fontWeight: 600 }}>
                          #{reviews.length - i} · {review.kind === 'ai' ? 'AI' : 'Manual'}
                        </td>
                        <td>{formatDate(review.createdAt)}</td>
                        <td style={{ color: 'var(--muted)' }}>
                          {review.rubricVersion}
                          {review.promptVersion ? ` · ${review.promptVersion}` : ''}
                        </td>
                        <td>
                          {review.progress.complete ? (
                            <Pill tone="green">Complete</Pill>
                          ) : (
                            <Pill tone="blue">
                              Verifying · {review.progress.done} of {review.progress.total}
                            </Pill>
                          )}
                        </td>
                        <td>
                          {review.result ? (
                            `${formatScore(review.result.overall)} · ${review.result.rating}`
                          ) : (
                            <span style={{ color: 'var(--muted)' }}>Provisional</span>
                          )}
                        </td>
                        <td>
                          {review.progress.complete ? (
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
    </main>
  )
}
