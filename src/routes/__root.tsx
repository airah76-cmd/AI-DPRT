/// <reference types="vite/client" />
import type { ReactNode } from 'react'
import { HeadContent, Link, Scripts, createRootRoute } from '@tanstack/react-router'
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
  notFoundComponent: NotFound,
})

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <header className="app-header">
          <div className="app-header-inner">
            <Link to="/" className="brand">
              <span className="brand-mark" aria-hidden="true">DP</span>
              AI-DPRT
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
        {children}
        <Scripts />
      </body>
    </html>
  )
}

function NotFound() {
  return (
    <main className="page narrow">
      <h1>Page not found</h1>
      <p className="lead">
        This page does not exist, or it held sample data that was cleared when the page reloaded.
      </p>
      <div>
        <Link to="/" className="btn primary">
          Back to plans
        </Link>
      </div>
    </main>
  )
}
