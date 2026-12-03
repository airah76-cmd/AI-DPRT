// The one pattern for loading, not-found, error, empty and saving states,
// used by every screen (ticket 12). The disclaimer is in the page shell
// (routes/__root.tsx), so it is on these pages too.
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link, useRouter } from '@tanstack/react-router'
import { Icon } from './ui'

/** Shown while a page's data loads from the server. */
export function PageLoading({ label }: { label: string }) {
  return (
    <main className="page">
      <p role="status" className="hint">
        {label}
      </p>
    </main>
  )
}

/** Shown when a page's data could not be loaded. "Try again" loads it again. */
export function PageLoadError({ what }: { what: string }) {
  const router = useRouter()
  return (
    <main className="page narrow">
      <div role="alert" className="stack">
        <h1>Could not load {what}</h1>
        <Notice tone="warn">Check your connection and try again. If it keeps happening, the database may be unavailable.</Notice>
      </div>
      <div className="row">
        <button type="button" className="btn primary" onClick={() => void router.invalidate()}>
          Try again
        </button>
        {/* A full page load, in case the error is in the page already open. */}
        <a href="/" className="btn">
          Back to plans
        </a>
      </div>
    </main>
  )
}

/** Friendly page for an address with nothing behind it. */
export function NotFoundPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="page narrow">
      <nav aria-label="Breadcrumb" className="crumbs">
        <Link to="/">Plans</Link> / Not found
      </nav>
      <h1>{title}</h1>
      <p className="lead">{children}</p>
      <div>
        <Link to="/" className="btn primary">
          Back to plans
        </Link>
      </div>
    </main>
  )
}

/** A list with nothing in it yet. */
export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {children}
    </div>
  )
}

/** Info or warning banner. */
export function Notice({ tone, children }: { tone: 'info' | 'warn'; children: ReactNode }) {
  return (
    <div role="note" className={`banner ${tone}`}>
      {tone === 'info' ? <Icon.info /> : <Icon.warn />}
      <div className="banner-body">{children}</div>
    </div>
  )
}

/** Why a save, run or export failed. Announced at once. */
export function SaveError({ children }: { children: ReactNode }) {
  return children ? (
    <span role="alert" className="error">
      {children}
    </span>
  ) : null
}

/**
 * Says a change out loud for screen readers; the same change is visible on
 * screen. Keep it on the page all the time: only its text changes.
 */
export function LiveStatus({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="sr-only">
      {children}
    </div>
  )
}

/**
 * A button with a saving state. While busy it ignores clicks but keeps keyboard
 * focus (a button with `disabled` would lose it).
 */
export function BusyButton({
  busy,
  busyLabel,
  icon,
  onClick,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { busy: boolean; busyLabel: string; icon?: ReactNode }) {
  return (
    <button
      type="button"
      {...rest}
      aria-disabled={busy || undefined}
      aria-busy={busy || undefined}
      onClick={(e) => {
        if (busy) e.preventDefault()
        else onClick?.(e)
      }}
    >
      {icon}
      <span>{busy ? busyLabel : children}</span>
    </button>
  )
}
