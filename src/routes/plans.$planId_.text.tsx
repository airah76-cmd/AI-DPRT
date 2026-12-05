import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { PlanError, PlanNotFound } from '../components/plan-pages'
import { PageLoading } from '../components/states'
import { countPages } from '../lib/format'
import { sectionIds, textSections } from '../lib/plan-text'
import { getPlan } from '../server/plans'

export const Route = createFileRoute('/plans/$planId_/text')({
  loader: async ({ params }) => {
    const detail = await getPlan({ data: { planId: params.planId } })
    if (!detail) throw notFound()
    return detail
  },
  head: () => ({ meta: [{ title: 'Plan text — AI-DPRT' }] }),
  component: PlanTextPage,
  pendingComponent: () => <PageLoading label="Loading plan…" />,
  errorComponent: PlanError,
  notFoundComponent: PlanNotFound,
})

function PlanTextPage() {
  const { plan } = Route.useLoaderData()
  const params = { planId: plan.id }
  const pages = countPages(plan.planText)
  const sections = textSections(plan.planText)
  const ids = sectionIds(sections)

  return (
    <main className="page narrow">
      <nav aria-label="Breadcrumb" className="crumbs">
        <Link to="/">Plans</Link> /{' '}
        <Link to="/plans/$planId" params={params}>
          {plan.pbtName} {plan.year}
        </Link>{' '}
        / Full text
      </nav>
      <div className="titles stack tight">
        <h1>{plan.title}</h1>
        <p className="lead">
          {pages.count ? `Full text · ${pages.count} page markers · [p.${pages.first}] to [p.${pages.last}]` : 'Full text · no page markers'}
        </p>
      </div>
      <nav aria-label="Go to page" className="page-jumps">
        {sections.map(
          (s, i) =>
            s.page !== null && (
              <a key={i} href={`#${ids[i]}`}>
                [p.{s.page}]
              </a>
            ),
        )}
      </nav>
      {sections.map((s, i) => (
        <section key={i} id={ids[i]} className="card plan-page">
          {s.page !== null && <h2 className="mono">[p.{s.page}]</h2>}
          <pre>{s.text || '(no text on this page)'}</pre>
        </section>
      ))}
      <div>
        <Link to="/plans/$planId" params={params} className="btn">
          Back to plan
        </Link>
      </div>
    </main>
  )
}
