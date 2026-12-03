import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { PlanForm } from '../components/PlanForm'
import { createPlan } from '../server/plans'

export const Route = createFileRoute('/plans/new')({
  head: () => ({ meta: [{ title: 'New plan — AI-DPRT' }] }),
  component: NewPlanPage,
})

function NewPlanPage() {
  const navigate = useNavigate()
  return (
    <main className="page narrow">
      <nav aria-label="Breadcrumb" className="crumbs">
        <Link to="/">Plans</Link> / New plan
      </nav>
      <div className="titles stack tight">
        <h1>New plan</h1>
        <p className="lead">Create the plan record, list what is missing, then paste the plan text.</p>
      </div>
      <PlanForm
        submitLabel="Save plan"
        cancel={
          <Link to="/" className="btn">
            Cancel
          </Link>
        }
        save={async (values) => {
          const result = await createPlan({ data: values })
          if (!result.ok) return result
          await navigate({ to: '/plans/$planId', params: { planId: result.planId } })
          return null
        }}
      />
    </main>
  )
}
