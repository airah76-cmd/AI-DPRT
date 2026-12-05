/// <reference types="vite/client" />
import { useEffect, type ReactNode } from 'react'
import { HeadContent, Link, Scripts, createRootRoute, useRouter } from '@tanstack/react-router'
import appCss from '../styles.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'AI-DPRT — Preparedness plan review (pilot)' },
    ],
    links: [
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap' },
      { rel: 'stylesheet', href: appCss },
    ],
  }),
  shellComponent: RootDocument,
})

/**
 * After moving to another page, puts the keyboard on its heading: screen readers
 * then read the new page, and Tab continues from its top.
 */
function useHeadingFocus() {
  const router = useRouter()
  useEffect(
    () =>
      router.subscribe('onRendered', ({ fromLocation, toLocation }) => {
        if (!fromLocation || fromLocation.pathname === toLocation.pathname) return
        const heading = document.querySelector<HTMLElement>('main h1')
        if (!heading) return
        heading.tabIndex = -1
        heading.focus({ preventScroll: true })
      }),
    [router],
  )
}

function RootDocument({ children }: { children: ReactNode }) {
  useHeadingFocus()
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <a href="#content" className="skip-link">
          Skip to content
        </a>
        <header className="app-header">
          <div className="app-header-inner">
            <Link to="/" className="brand">
              <span className="brand-mark" aria-hidden="true">DP</span>
              <span className="brand-text">
                <span className="brand-name">AI-DPRT</span>
                <span className="brand-sub">AI Disaster Planning Review Toolkit</span>
              </span>
            </Link>
            <nav aria-label="Main" className="main-nav">
              <Link to="/" activeOptions={{ exact: true }} activeProps={{ className: 'active' }}>
                Plans
              </Link>
              <Link to="/plans/new" activeProps={{ className: 'active' }}>
                New plan
              </Link>
            </nav>
          </div>
          <div role="note" className="disclaimer">
            Draft for officer verification. Not an official assessment.
          </div>
        </header>
        <div id="content" tabIndex={-1}>
          {children}
        </div>
        <Scripts />
      </body>
    </html>
  )
}
