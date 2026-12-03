import { useState } from 'react'
import { Link, createFileRoute, notFound, useNavigate, useRouter } from '@tanstack/react-router'
import { PlanForm } from '../components/PlanForm'
import { PlanError, PlanNotFound } from '../components/plan-pages'
import { PageLoading } from '../components/states'
import { Icon } from '../components/ui'
import { planChanges } from '../lib/plan-changes'
import { getPlan, updatePlan } from '../server/plans'

export const Route = createFileRoute('/plans/$planId_/edit')({
  loader: async ({ params }) => {
    const detail = await getPlan({ data: { planId: params.planId } })
    if (!detail) throw notFound()
    return detail
  },
  // Never reuse an earlier copy: the form must start from the saved plan.
  gcTime: 0,
  head: () => ({ meta: [{ title: 'Edit plan — AI-DPRT' }] }),
  component: EditPlanPage,
  pendingComponent: () => <PageLoading label="Loading plan…" />,
  errorComponent: PlanError,
  notFoundComponent: PlanNotFound,
})

function EditPlanPage() {
  const { plan, reviews } = Route.useLoaderData()
  return <EditPlan key={plan.id} plan={plan} reviewCount={reviews.length} />
}

type Plan = NonNullable<Awaited<ReturnType<typeof getPlan>>>['plan']

function EditPlan({ plan, reviewCount }: { plan: Plan; reviewCount: number }) {
  const navigate = useNavigate()
  const router = useRouter()
  // What the form opened with. Only fields the officer changed from this are sent.
  const [initial] = useState(plan)
  const params = { planId: plan.id }

  return (
    <main className="page narrow">
      <nav aria-label="Breadcrumb" className="crumbs">
        <Link to="/">Plans</Link> /{' '}
        <Link to="/plans/$planId" params={params}>
          {plan.pbtName} {plan.year}
        </Link>{' '}
        / Edit
      </nav>
      <div className="titles stack tight">
        <h1>Edit plan details</h1>
        <p className="lead">Every change is recorded in the audit log.</p>
      </div>
      {reviewCount > 0 && (
        <div role="note" className="banner warn">
          <Icon.warn />
          <span>
            <strong>
              This plan already has {reviewCount} {reviewCount === 1 ? 'review' : 'reviews'}.
            </strong>{' '}
            Existing scores, quotes and notes will not change. The PBT name, title, year and documents not provided will update on the
            review screens. If you change the plan text, quotes and page numbers in existing reviews may no longer match it.
          </span>
        </div>
      )}
      <PlanForm
        initial={initial}
        submitLabel="Save changes"
        cancel={
          <Link to="/plans/$planId" params={params} className="btn">
            Cancel
          </Link>
        }
        save={async (values) => {
          const { set } = planChanges(initial, values)
          if (Object.keys(set).length > 0) {
            const result = await updatePlan({ data: { planId: plan.id, changes: set } })
            if (!result.ok) return result
            // Other pages must not show the old details from memory.
            router.clearCache()
          }
          await navigate({ to: '/plans/$planId', params })
          return null
        }}
      />
    </main>
  )
}
