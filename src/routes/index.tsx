import { Link, createFileRoute, useRouter } from '@tanstack/react-router'
import { Icon, PageLoadError, PageLoading, Pill } from '../components/ui'
import { formatScore } from '../scoring'
import { listPlans } from '../server/plans'

export const Route = createFileRoute('/')({
  loader: () => listPlans(),
  component: PlansPage,
  pendingComponent: () => <PageLoading label="Loading plans…" />,
  errorComponent: PlansError,
})

function PlansError() {
  const router = useRouter()
  return <PageLoadError what="the plans" retry={() => router.invalidate()} />
}

function PlansPage() {
  const { plans, counts } = Route.useLoaderData()

  return (
    <main className="page">
      <div className="page-head">
        <div className="titles">
          <h1>Preparedness plans</h1>
          <p className="lead">Flood preparedness plans loaded for review. Public or dummy plans only.</p>
        </div>
        <Link to="/plans/new" className="btn primary">
          <Icon.plus />
          New plan
        </Link>
      </div>

      <div className="grid-auto">
        <div className="card stat">
          <span className="label">Plans</span>
          <span className="value">{counts.plans}</span>
        </div>
        <div className="card stat">
          <span className="label">Reviews awaiting verification</span>
          <span className="value">{counts.awaitingVerification}</span>
        </div>
        <div className="card stat">
          <span className="label">Open actions</span>
          <span className="value">{counts.openActions}</span>
        </div>
      </div>

      <section className="card flush" aria-labelledby="plansHead">
        <div className="card-head">
          <h2 id="plansHead">All plans</h2>
        </div>
        {plans.length === 0 ? (
          <div className="stack tight" style={{ padding: 20, alignItems: 'flex-start' }}>
            <p style={{ margin: 0, fontWeight: 600 }}>No plans yet</p>
            <p className="hint" style={{ margin: 0 }}>
              Create a plan record and paste its text to start a review.
            </p>
            <Link to="/plans/new" className="btn primary">
              <Icon.plus />
              New plan
            </Link>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data" style={{ minWidth: 760 }}>
              <thead>
                <tr>
                  <th>PBT</th>
                  <th>Plan title</th>
                  <th>Year</th>
                  <th>Latest review</th>
                  <th>Score</th>
                  <th>
                    <span className="sr-only">Open</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {plans.map((plan) => {
                  const latest = plan.latestReview
                  return (
                    <tr key={plan.id}>
                      <td style={{ fontWeight: 600 }}>{plan.pbtName}</td>
                      <td>{plan.title}</td>
                      <td>{plan.year}</td>
                      <td>
                        {!latest ? (
                          <Pill tone="grey">No review yet</Pill>
                        ) : latest.progress.complete ? (
                          <Pill tone="green">Complete</Pill>
                        ) : (
                          <Pill tone="blue">
                            Verifying · {latest.progress.done} of {latest.progress.total}
                          </Pill>
                        )}
                      </td>
                      <td style={{ color: 'var(--muted)' }}>
                        {latest?.result ? `${formatScore(latest.result.overall)} · ${latest.result.rating}` : latest ? 'Provisional' : '—'}
                      </td>
                      <td>
                        <Link to="/plans/$planId" params={{ planId: plan.id }} style={{ fontWeight: 600, textDecoration: 'none' }}>
                          Open plan
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  )
}
