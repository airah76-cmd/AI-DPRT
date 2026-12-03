import { Link, createFileRoute } from '@tanstack/react-router'
import { Cell, DataTable } from '../components/DataTable'
import { EmptyState, PageLoadError, PageLoading } from '../components/states'
import { Icon, Pill } from '../components/ui'
import { formatScore } from '../scoring'
import { listPlans } from '../server/plans'

export const Route = createFileRoute('/')({
  loader: () => listPlans(),
  head: () => ({ meta: [{ title: 'Plans — AI-DPRT' }] }),
  component: PlansPage,
  pendingComponent: () => <PageLoading label="Loading plans…" />,
  errorComponent: () => <PageLoadError what="the plans" />,
})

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

      <div className="grid-auto" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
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
          <h2 id="plansHead" style={{ fontSize: 16 }}>All plans</h2>
        </div>
        {plans.length === 0 ? (
          <EmptyState title="No plans yet">
            <p className="hint">Create a plan record and paste its text to start a review.</p>
            <Link to="/plans/new" className="btn primary">
              <Icon.plus />
              New plan
            </Link>
          </EmptyState>
        ) : (
          <DataTable label="All plans" minWidth={760} className="roomy" columns={[{ label: 'PBT' }, { label: 'Plan title' }, { label: 'Year' }, { label: 'Latest review' }, { label: 'Score' }, { label: 'Open' }]}>
                {plans.map((plan) => {
                  const latest = plan.latestReview
                  return (
                    <tr role="row" key={plan.id}>
                      <Cell label="PBT" style={{ fontWeight: 600 }}>{plan.pbtName}</Cell>
                      <Cell label="Plan title">{plan.title}</Cell>
                      <Cell label="Year">{plan.year}</Cell>
                      <Cell label="Latest review">
                        {!latest ? (
                          <Pill tone="grey">No review yet</Pill>
                        ) : latest.progress.complete ? (
                          <Pill tone="green">Complete</Pill>
                        ) : (
                          <Pill tone="blue">
                            Verifying · {latest.progress.done} of {latest.progress.total}
                          </Pill>
                        )}
                      </Cell>
                      <Cell label="Score" style={{ color: 'var(--muted)' }}>
                        {latest?.result ? `${formatScore(latest.result.overall)} · ${latest.result.rating}` : latest ? 'Provisional' : '—'}
                      </Cell>
                      <Cell label="Open">
                        <Link to="/plans/$planId" params={{ planId: plan.id }} style={{ fontWeight: 600, textDecoration: 'none' }}>
                          Open plan
                        </Link>
                      </Cell>
                    </tr>
                  )
                })}
              </DataTable>
        )}
      </section>
    </main>
  )
}
