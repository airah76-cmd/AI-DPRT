import { Link, createFileRoute } from '@tanstack/react-router'
import { Icon, Pill, SampleDataNote } from '../components/ui'
import { calculate, formatScore } from '../scoring'
import { progress, reviewsFor, scoreMap, scoresFor, useStore } from '../data/store'

export const Route = createFileRoute('/')({
  component: PlansPage,
})

function PlansPage() {
  const rows = useStore((s) =>
    s.plans.map((plan) => {
      const latest = reviewsFor(s, plan.id)[0]
      const scores = latest ? scoresFor(s, latest.id) : []
      const p = progress(scores)
      const result = latest && p.complete ? calculate(scoreMap(scores)) : null
      return { plan, latest, p, result }
    }),
  )
  const awaiting = rows.filter((r) => r.latest && !r.p.complete).length
  const openActions = useStore((s) => s.actions.filter((a) => a.status !== 'Done').length)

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
          <span className="value">{rows.length}</span>
        </div>
        <div className="card stat">
          <span className="label">Reviews awaiting verification</span>
          <span className="value">{awaiting}</span>
        </div>
        <div className="card stat">
          <span className="label">Open actions</span>
          <span className="value">{openActions}</span>
        </div>
      </div>

      <section className="card flush" aria-labelledby="plansHead">
        <div className="card-head">
          <h2 id="plansHead">All plans</h2>
        </div>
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
              {rows.map(({ plan, latest, p, result }) => (
                <tr key={plan.id}>
                  <td style={{ fontWeight: 600 }}>{plan.pbtName}</td>
                  <td>{plan.title}</td>
                  <td>{plan.year}</td>
                  <td>
                    {!latest ? (
                      <Pill tone="grey">No review yet</Pill>
                    ) : p.complete ? (
                      <Pill tone="green">Complete</Pill>
                    ) : (
                      <Pill tone="blue">
                        Verifying · {p.done} of {p.total}
                      </Pill>
                    )}
                  </td>
                  <td style={{ color: 'var(--muted)' }}>
                    {result ? `${formatScore(result.overall)} · ${result.rating}` : latest ? 'Provisional' : '—'}
                  </td>
                  <td>
                    <Link to="/plans/$planId" params={{ planId: plan.id }} style={{ fontWeight: 600, textDecoration: 'none' }}>
                      Open plan
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <SampleDataNote />
    </main>
  )
}
