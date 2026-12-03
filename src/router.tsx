import { createRouter } from '@tanstack/react-router'
import { NotFoundPage, PageLoadError, PageLoading } from './components/states'
import { routeTree } from './routeTree.gen'

export function getRouter() {
  return createRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: 'intent',
    // Used by any page that does not set its own.
    defaultPendingComponent: () => <PageLoading label="Loading…" />,
    defaultErrorComponent: () => <PageLoadError what="this page" />,
    defaultNotFoundComponent: () => <NotFoundPage title="Page not found">There is no page at this address. Check the link, or start from the plans list.</NotFoundPage>,
  })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
