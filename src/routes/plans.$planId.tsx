import { useEffect, useRef, useState } from 'react'
import { Link, createFileRoute, notFound, useNavigate, useRouter } from '@tanstack/react-router'
import { createManualReview, runAiReview } from '../server/reviews'
import { PlanError, PlanNotFound } from '../components/plan-pages'
import { Cell, DataTable } from '../components/DataTable'
import { BusyButton, EmptyState, PageLoading, SaveError } from '../components/states'
import { Icon, Pill } from '../components/ui'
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
  head: () => ({ meta: [{ title: 'Plan — AI-DPRT' }] }),
  component: PlanDetailPage,
  pendingComponent: () => <PageLoading label="Loading plan…" />,
  errorComponent: PlanError,
  notFoundComponent: PlanNotFound,
})

/** Creates a manual review (or reopens the unfinished one) and opens Verify. */
function ScoreManuallyButton({ planId, disabled }: { planId: string; disabled: boolean }) {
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
      <BusyButton className="btn" onClick={() => void start()} disabled={disabled} busy={starting} busyLabel="Starting…">
        Score manually
      </BusyButton>
      <SaveError>{error}</SaveError>
    </>
  )
}

/** The run buttons, the running message and the error (PlanDetail.dc.html). */
function StartReview({ planId, pageCount }: { planId: string; pageCount: number }) {
  const navigate = useNavigate()
  const router = useRouter()
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  // A ref as well as state: two clicks in the same moment must start one run.
  const busy = useRef(false)
  // If the officer leaves while it runs, do not pull them to the Verify screen.
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  async function run() {
    if (busy.current) return
    busy.current = true
    setRunning(true)
    setError('')
    try {
      const result = await runAiReview({ data: { planId } })
      if (!mounted.current) return
      if (result.ok) {
        await navigate({ to: '/reviews/$reviewId/verify', params: { reviewId: result.reviewId } })
      } else {
        setError(result.error)
      }
    } catch {
      if (!mounted.current) return
      // The server may have finished even though the reply was lost.
      setError('The connection was lost before the review came back. Check the list of reviews below before running it again.')
      void router.invalidate()
    } finally {
      busy.current = false
      if (mounted.current) setRunning(false)
    }
  }

  return (
    <>
      <div className="row">
        <BusyButton className="btn primary" onClick={() => void run()} busy={running} busyLabel="Running…" icon={<Icon.play />}>
          Run AI review
        </BusyButton>
        <ScoreManuallyButton planId={planId} disabled={running} />
      </div>
      <SaveError>{error}</SaveError>
      <div role="status">
        {running && (
          <div className="run-status">
            <div className="row between run-status-head">
              <span>Gemini is reading {pageCount ? `${pageCount} pages` : 'the plan'}…</span>
              <span>about 30–60 s</span>
            </div>
            <div className="progress-bar running" aria-hidden="true">
              <div />
            </div>
            <span className="run-status-note">Keep this page open. If the reply does not match the schema it is retried once, then an error is shown here.</span>
          </div>
        )}
      </div>
    </>
  )
}

function PlanDetailPage() {
  const { plan, reviews, repeatRunDiff, aiModel, promptVersion } = Route.useLoaderData()
  const pages = countPages(plan.planText)
  // Run numbers of the AI reviews, newest first, as in the list below.
  const aiRuns = reviews.flatMap((r, i) => (r.kind === 'ai' ? [reviews.length - i] : []))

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
        {/* No preload: the form must start from the saved plan, not an earlier copy. */}
        <Link to="/plans/$planId/edit" params={{ planId: plan.id }} preload={false} className="btn">
          Edit plan details
        </Link>
      </div>

      <div className="split">
        <div className="main" style={{ gap: 24 }}>
          <section className="card" aria-labelledby="runHead">
            <h2 id="runHead">Start a review</h2>
            <p style={{ color: 'var(--text-2)', fontSize: 14 }}>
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
                <dd style={{ margin: '2px 0 0', fontWeight: 600 }}>{promptVersion}</dd>
              </div>
              <div style={{ background: 'var(--bg)', borderRadius: 8, padding: '10px 12px' }}>
                <dt style={{ color: 'var(--muted)' }}>Model</dt>
                <dd style={{ margin: '2px 0 0', fontWeight: 600 }}>{aiModel ?? 'Not set up'}</dd>
              </div>
            </dl>
            <StartReview key={plan.id} planId={plan.id} pageCount={pages.count} />
          </section>

          <section className="card flush" aria-labelledby="revHead">
            <div className="card-head">
              <h2 id="revHead" style={{ fontSize: 16 }}>
                Reviews of this plan
              </h2>
              {repeatRunDiff !== null && (
                <span className="hint">
                  Repeat-run check: <strong style={{ color: 'var(--text)' }}>{repeatRunDiff} of 28 AI scores differ</strong> between runs{' '}
                  {aiRuns[1]} and {aiRuns[0]}
                </span>
              )}
            </div>
            {reviews.length === 0 ? (
              <EmptyState title="No reviews yet">
                <p className="hint">Run the AI review or score manually to start one.</p>
              </EmptyState>
            ) : (
              <DataTable label="Reviews of this plan" minWidth={680} className="roomy" columns={[{ label: 'Run' }, { label: 'Date' }, { label: 'Versions' }, { label: 'Status' }, { label: 'Result' }, { label: 'Open' }]}>
                    {reviews.map((review, i) => (
                      <tr role="row" key={review.id}>
                        <Cell label="Run" style={{ fontWeight: 600 }}>
                          #{reviews.length - i} · {review.kind === 'ai' ? 'AI' : 'Manual'}
                        </Cell>
                        <Cell label="Date">{formatDate(review.createdAt)}</Cell>
                        <Cell label="Versions" style={{ color: 'var(--muted)' }}>
                          {review.rubricVersion}
                          {review.promptVersion ? ` · ${review.promptVersion}` : ''}
                        </Cell>
                        <Cell label="Status">
                          {review.progress.complete ? (
                            <Pill tone="green">Complete</Pill>
                          ) : (
                            <Pill tone="blue">
                              Verifying · {review.progress.done} of {review.progress.total}
                            </Pill>
                          )}
                        </Cell>
                        <Cell label="Result">
                          {review.result ? (
                            `${formatScore(review.result.overall)} · ${review.result.rating}`
                          ) : (
                            <span style={{ color: 'var(--muted)' }}>Provisional</span>
                          )}
                        </Cell>
                        <Cell label="Open">
                          {review.progress.complete ? (
                            <Link to="/reviews/$reviewId/result" params={{ reviewId: review.id }} style={{ fontWeight: 600 }}>
                              View result
                            </Link>
                          ) : (
                            <Link to="/reviews/$reviewId/verify" params={{ reviewId: review.id }} style={{ fontWeight: 600 }}>
                              Continue
                            </Link>
                          )}
                        </Cell>
                      </tr>
                    ))}
                  </DataTable>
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
            <span style={{ fontSize: 14 }}>{pages.count ? `${pages.count} pages · [p.${pages.first}] to [p.${pages.last}]` : 'No page markers'}</span>
            <pre
              role="region"
              aria-label="Start of the plan text"
              tabIndex={0}
              style={{ margin: 0, maxHeight: 160, overflow: 'auto', background: 'var(--bg)', borderRadius: 8, padding: 10, fontSize: 12, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}
            >
              {plan.planText}
            </pre>
            <Link to="/plans/$planId/text" params={{ planId: plan.id }} style={{ fontSize: 14, fontWeight: 600 }}>
              View full text
            </Link>
          </section>
        </aside>
      </div>
    </main>
  )
}
