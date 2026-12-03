import { NotFoundPage, PageLoadError } from './states'

/** Shown by the plan pages when the plan could not be loaded. */
export function PlanError() {
  return <PageLoadError what="this plan" />
}

/** Shown by the plan pages for an address with no plan. */
export function PlanNotFound() {
  return <NotFoundPage title="Plan not found">There is no plan at this address. Check the link, or open the plan from the plans list.</NotFoundPage>
}

/** Shown by the Verify, Result and Action register pages for an address with no review. */
export function ReviewNotFound() {
  return <NotFoundPage title="Review not found">There is no review at this address. Open it from its plan instead.</NotFoundPage>
}
