import { useState } from 'react'
import { Link, createFileRoute, notFound, useRouter } from '@tanstack/react-router'
import { ExportButton } from '../components/ExportButton'
import { Icon, PageLoadError, PageLoading, Pill } from '../components/ui'
import { findItem } from '../rubric'
import {
  ACTION_LIMITS,
  ACTION_STATUSES,
  MAX_ACTIONS,
  isPlaceholderOwner,
  requiredErrors,
  type ActionErrors,
  type ActionFields,
  type ActionStatus,
} from '../lib/action-rules'
import { formatDate } from '../lib/format'
import { addAction, discardAction, listActions, updateAction, type ActionRegister, type RegisterAction, type SaveActionResult } from '../server/actions'

export const Route = createFileRoute('/reviews/$reviewId/actions')({
  loader: async ({ params }) => {
    const register = await listActions({ data: { reviewId: params.reviewId } })
    if (!register) throw notFound()
    return register
  },
  // Always loaded fresh: never an older register after a change on Verify.
  preload: false,
  gcTime: 0,
  component: ActionsPage,
  pendingComponent: () => <PageLoading label="Loading action register…" />,
  errorComponent: ActionsError,
  notFoundComponent: ReviewNotFound,
})

function ActionsError() {
  const router = useRouter()
  return <PageLoadError what="the action register" retry={() => router.invalidate()} />
}

function ReviewNotFound() {
  return (
    <main className="page narrow">
      <nav aria-label="Breadcrumb" className="crumbs">
        <Link to="/">Plans</Link> / Not found
      </nav>
      <h1>Review not found</h1>
      <p className="lead">There is no review at this address. Open it from its plan instead.</p>
      <div>
        <Link to="/" className="btn primary">
          Back to plans
        </Link>
      </div>
    </main>
  )
}

const STATUS_TONE: Record<ActionStatus, 'grey' | 'blue' | 'green'> = { 'Not started': 'grey', 'In progress': 'blue', Done: 'green' }

/** openId value while the officer writes a new action. */
const NEW = 'new'

function ActionsPage() {
  const { reviewId } = Route.useParams()
  const register = Route.useLoaderData()
  // Keyed by review: the saved register replaces this one as each save comes back.
  return <ActionsScreen key={reviewId} initial={register} />
}

type SaveFailure = { errors: ActionErrors; message: string }

function ActionsScreen({ initial }: { initial: ActionRegister }) {
  const [register, setRegister] = useState(initial)
  const { review, plan, actions, uncovered, progress } = register
  const reviewId = review.id
  const manual = review.kind === 'manual'
  const [openId, setOpenId] = useState<string | null>(() => initial.actions.find((a) => !a.confirmed)?.id ?? null)
  const [saving, setSaving] = useState(false)

  const open = actions.find((a) => a.id === openId)
  const confirmedCount = actions.filter((a) => a.confirmed).length
  const full = actions.length >= MAX_ACTIONS
  const pending = progress.total - progress.done

  /** Only a successful save changes what is shown. Resolves to what went wrong, or null when saved. */
  async function save(run: () => Promise<SaveActionResult>): Promise<SaveFailure | null> {
    setSaving(true)
    try {
      const result = await run()
      if (!result.ok) return { errors: result.errors, message: result.message }
      setRegister(result.register)
      setOpenId(null)
      return null
    } catch {
      return { errors: {}, message: 'Could not save. Check your connection and try again.' }
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="page">
      <nav aria-label="Breadcrumb" className="crumbs">
        <Link to="/">Plans</Link> /{' '}
        <Link to="/plans/$planId" params={{ planId: plan.id }}>
          {plan.pbtName} {plan.year}
        </Link>{' '}
        /{' '}
        <Link to="/reviews/$reviewId/result" params={{ reviewId }}>
          Result
        </Link>{' '}
        / Action register
      </nav>

      <div className="page-head">
        <div className="titles">
          <h1>Action register</h1>
          <p className="lead">
            {manual ? 'Actions for items scored 0–2, critical gaps first.' : 'AI-drafted actions for items scored 0–2, critical gaps first. Confirm each one.'}{' '}
            <strong style={{ color: 'var(--text)' }}>
              {confirmedCount} of {actions.length} confirmed.
            </strong>
          </p>
        </div>
        <ExportButton reviewId={reviewId} kind="actions" className="btn primary" />
      </div>

      {pending > 0 && (
        <div role="note" className="banner info">
          <Icon.info />
          <span>
            {pending} of {progress.total} items {pending === 1 ? 'is' : 'are'} not verified yet. The checks on this page use verified scores only.{' '}
            <Link to="/reviews/$reviewId/verify" params={{ reviewId }}>
              Continue verifying
            </Link>
          </span>
        </div>
      )}

      {uncovered.length > 0 && (
        <div role="note" className="banner warn">
          <Icon.warn />
          <div className="stack tight" style={{ gap: 8, alignItems: 'flex-start' }}>
            <span>
              <strong>Items scored 0–2 with no action:</strong> {uncovered.join(', ')}
            </span>
            <button type="button" className="btn small" disabled={full || saving} onClick={() => setOpenId(NEW)}>
              <Icon.plus />
              Add action
            </button>
            {full && <span>This review already has {MAX_ACTIONS} actions. Discard one before adding another.</span>}
          </div>
        </div>
      )}

      <section className="card flush" aria-labelledby="listHead">
        <div className="card-head">
          <h2 id="listHead" style={{ fontSize: 16 }}>
            Actions
          </h2>
        </div>
        <div className="table-wrap">
          <table className="data" style={{ minWidth: 1000 }}>
            <thead>
              <tr>
                <th>#</th>
                <th>Addresses</th>
                <th style={{ width: '30%' }}>Action</th>
                <th>Owner</th>
                <th>Deadline</th>
                <th>Indicator</th>
                <th>Status</th>
                <th>Officer</th>
              </tr>
            </thead>
            <tbody>
              {actions.length === 0 && (
                <tr>
                  <td colSpan={8} className="hint">
                    No actions yet.
                  </td>
                </tr>
              )}
              {actions.map((a, i) => {
                const gaps = a.criticalGaps.filter((g) => !g.pending).map((g) => g.code)
                const pendingGaps = a.criticalGaps.filter((g) => g.pending).map((g) => g.code)
                return (
                  <tr key={a.id} className={a.id === openId ? 'highlight' : ''}>
                    <td style={{ fontWeight: 700 }}>{i + 1}</td>
                    <td>
                      <div className="stack tight" style={{ gap: 4, alignItems: 'flex-start' }}>
                        {gaps.length > 0 && <Pill tone="red">{gaps.join(' · ')}</Pill>}
                        {pendingGaps.length > 0 && <Pill tone="grey">{pendingGaps.join(' · ')} not verified</Pill>}
                        <span style={{ fontSize: 13, color: 'var(--text-2)' }}>{a.criteriaAddressed.join(', ') || 'No items'}</span>
                        {a.raisedItems.length > 0 && <Pill tone="amber">Items now scored 3+: {a.raisedItems.join(', ')}</Pill>}
                      </div>
                    </td>
                    <td>{a.description}</td>
                    <td style={{ color: isPlaceholderOwner(a.owner) ? 'var(--orange-text)' : undefined }}>{a.owner}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{a.deadline ? formatDate(a.deadline) : <span className="hint">Not set</span>}</td>
                    <td style={{ color: 'var(--text-2)' }}>{a.indicator}</td>
                    <td>
                      <Pill tone={STATUS_TONE[a.status]}>{a.status}</Pill>
                    </td>
                    <td>
                      {a.confirmed ? (
                        <div className="stack tight" style={{ gap: 4 }}>
                          <span className="done-line" style={{ fontSize: 13 }}>
                            <Icon.check /> Confirmed
                          </span>
                          <button type="button" className="btn ghost small" style={{ padding: 0, justifyContent: 'flex-start' }} disabled={saving} onClick={() => setOpenId(a.id)}>
                            Edit
                          </button>
                        </div>
                      ) : (
                        <button type="button" className="btn small outline-accent" disabled={saving} onClick={() => setOpenId(a.id)}>
                          Review draft
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {openId === NEW && (
        <ActionEditor
          key={NEW}
          action={null}
          number={null}
          uncovered={uncovered}
          onClose={() => setOpenId(null)}
          onSave={(fields, criteriaAddressed) => save(() => addAction({ data: { reviewId, input: { ...fields, criteriaAddressed } } }))}
        />
      )}
      {open && (
        <ActionEditor
          key={open.id}
          action={open}
          number={actions.indexOf(open) + 1}
          uncovered={[]}
          onClose={() => setOpenId(null)}
          onSave={(fields) => save(() => updateAction({ data: { id: open.id, changes: { ...changedFields(open, fields), confirmed: true } } }))}
          onDiscard={() => save(() => discardAction({ data: { id: open.id } }))}
        />
      )}
    </main>
  )
}

function startingFields(a: RegisterAction | null): ActionFields {
  return {
    description: a?.description ?? '',
    owner: !a || isPlaceholderOwner(a.owner) ? '' : a.owner,
    deadline: a?.deadline ?? null,
    resources: a?.resources ?? '',
    indicator: a?.indicator ?? '',
    status: a?.status ?? 'Not started',
  }
}

/** Only what the officer changed, so a field edited elsewhere meanwhile is not put back. */
function changedFields(before: RegisterAction, form: ActionFields): Partial<ActionFields> {
  const start = startingFields(before)
  return Object.fromEntries(Object.entries(form).filter(([k, v]) => v !== start[k as keyof ActionFields]))
}

function ActionEditor({
  action,
  number,
  uncovered,
  onClose,
  onSave,
  onDiscard,
}: {
  /** null = a new, officer-written action. */
  action: RegisterAction | null
  number: number | null
  /** New action only: the items it can address. */
  uncovered: string[]
  onClose: () => void
  onSave: (fields: ActionFields, criteria: string[]) => Promise<SaveFailure | null>
  onDiscard?: () => Promise<SaveFailure | null>
}) {
  const [form, setForm] = useState(() => startingFields(action))
  const [criteria, setCriteria] = useState(uncovered)
  const [errors, setErrors] = useState<ActionErrors>({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState<'save' | 'discard' | null>(null)
  const [askDiscard, setAskDiscard] = useState(false)
  const confirmed = action?.confirmed ?? false
  const locked = busy !== null

  const set = (k: 'description' | 'owner' | 'resources' | 'indicator') => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value })

  /** On success this form closes; on failure it keeps what was typed and shows why. */
  async function run(kind: 'save' | 'discard', go: () => Promise<SaveFailure | null>) {
    setBusy(kind)
    setMessage('')
    setErrors({})
    const failed = await go()
    if (!failed) return
    setBusy(null)
    setErrors(failed.errors)
    setMessage(failed.message)
  }

  function submit() {
    // Same rules as the server; the server checks again.
    const errs = requiredErrors(form)
    if (!action && criteria.length === 0) errs.criteriaAddressed = 'Choose at least one item.'
    setMessage('')
    setErrors(errs)
    if (Object.keys(errs).length) return
    void run('save', () => onSave(form, criteria))
  }

  return (
    <section className="card selected" aria-labelledby="editHead" aria-busy={locked}>
      <div className="row between">
        <h2 id="editHead">
          {!action ? (
            'Add action'
          ) : (
            <>
              {confirmed ? 'Edit' : 'Confirm'} action {number}{' '}
              <span style={{ fontWeight: 500, color: 'var(--muted)', fontSize: 14 }}>· addresses {action.criteriaAddressed.join(', ') || 'no items'}</span>
            </>
          )}
        </h2>
        <Pill tone={confirmed ? 'green' : 'grey'}>{!action ? 'New' : confirmed ? 'Confirmed' : 'AI draft'}</Pill>
      </div>
      {!action && (
        <div className="stack tight" style={{ gap: 4 }}>
          <fieldset className="score-picker" disabled={locked}>
            <legend>Items this action addresses</legend>
            {uncovered.map((id) => (
              <label key={id} className={criteria.includes(id) ? 'on' : ''}>
                <input
                  type="checkbox"
                  checked={criteria.includes(id)}
                  onChange={(e) => setCriteria(e.target.checked ? [...criteria, id] : criteria.filter((c) => c !== id))}
                />
                {id} {findItem(id)?.title}
              </label>
            ))}
          </fieldset>
          <FieldError text={errors.criteriaAddressed} />
        </div>
      )}
      <label className="field">
        Action
        <textarea rows={2} value={form.description} maxLength={ACTION_LIMITS.description} disabled={locked} onChange={set('description')} />
        <FieldError text={errors.description} />
      </label>
      <div className="grid-auto">
        <label className="field">
          Owner
          <input value={form.owner} maxLength={ACTION_LIMITS.owner} disabled={locked} onChange={set('owner')} placeholder="Department or post" />
          <FieldError text={errors.owner} />
        </label>
        <label className="field">
          Deadline
          <input type="date" value={form.deadline ?? ''} disabled={locked} onChange={(e) => setForm({ ...form, deadline: e.target.value || null })} />
          <FieldError text={errors.deadline} />
        </label>
        <label className="field">
          Status
          <select value={form.status} disabled={locked} onChange={(e) => setForm({ ...form, status: e.target.value as ActionStatus })}>
            {ACTION_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid-auto" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
        <label className="field">
          Resources
          <input value={form.resources} maxLength={ACTION_LIMITS.resources} disabled={locked} onChange={set('resources')} placeholder="Staff, budget, equipment" />
          <FieldError text={errors.resources} />
        </label>
        <label className="field">
          Indicator
          <input value={form.indicator} maxLength={ACTION_LIMITS.indicator} disabled={locked} onChange={set('indicator')} />
          <FieldError text={errors.indicator} />
        </label>
      </div>
      {message && (
        <span role="alert" className="error">
          {message}
        </span>
      )}
      {askDiscard && onDiscard ? (
        <div className="row">
          <span style={{ fontSize: 14, fontWeight: 600 }}>Discard this confirmed action? It will leave the register and the CSV.</span>
          <button type="button" className="btn danger" disabled={locked} onClick={() => void run('discard', onDiscard)}>
            {busy === 'discard' ? 'Discarding…' : 'Yes, discard'}
          </button>
          <button type="button" className="btn" disabled={locked} onClick={() => setAskDiscard(false)}>
            Keep it
          </button>
        </div>
      ) : (
        <div className="row">
          <button type="button" className="btn primary" onClick={submit} disabled={locked}>
            {busy === 'save' ? 'Saving…' : !action ? 'Save action' : confirmed ? 'Save changes' : 'Confirm action'}
          </button>
          <button type="button" className="btn" onClick={onClose} disabled={locked}>
            Cancel
          </button>
          {onDiscard && (
            <button type="button" className="btn danger" disabled={locked} onClick={() => (confirmed ? setAskDiscard(true) : void run('discard', onDiscard))}>
              {busy === 'discard' ? 'Discarding…' : confirmed ? 'Discard action' : 'Discard draft'}
            </button>
          )}
        </div>
      )}
    </section>
  )
}

function FieldError({ text }: { text: string | undefined }) {
  return text ? (
    <span role="alert" className="error">
      {text}
    </span>
  ) : null
}
