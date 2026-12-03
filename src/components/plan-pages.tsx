import { Link, useRouter } from '@tanstack/react-router'
import { PageLoadError } from './ui'

/** Shown by the plan pages when the plan could not be loaded. */
export function PlanError() {
  const router = useRouter()
  return <PageLoadError what="this plan" retry={() => router.invalidate()} />
}

/** Shown by the plan pages for an address with no plan. */
export function PlanNotFound() {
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
