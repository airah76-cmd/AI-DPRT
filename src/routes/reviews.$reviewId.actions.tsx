import { useEffect, useRef, useState } from 'react'
import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { ExportButton } from '../components/ExportButton'
import { ReviewNotFound } from '../components/plan-pages'
import { Cell, DataTable } from '../components/DataTable'
import { Field, focusFirstInvalid } from '../components/Field'
import { BusyButton, EmptyState, LiveStatus, Notice, PageLoadError, PageLoading, SaveError } from '../components/states'
import { Icon, Pill } from '../components/ui'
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
  head: () => ({ meta: [{ title: 'Action register — AI-DPRT' }] }),
  component: ActionsPage,
  pendingComponent: () => <PageLoading label="Loading action register…" />,
  errorComponent: () => <PageLoadError what="the action register" />,
  notFoundComponent: ReviewNotFound,
})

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

  const [said, setSaid] = useState('')
  const mainRef = useRef<HTMLElement>(null)
  /** The row whose button gets the keyboard back when the form closes. */
  const lastOpen = useRef(openId)
  const firstRender = useRef(true)

  useEffect(() => {
    // The form that is open when the page loads does not take the keyboard.
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    const find = (selector: string) => mainRef.current?.querySelector<HTMLElement>(selector)
    if (openId) {
      lastOpen.current = openId
      const heading = find('#editHead')
      heading?.focus()
      heading?.scrollIntoView({ block: 'nearest' })
    } else (find(`[data-open="${lastOpen.current}"]`) ?? find('#listHead'))?.focus()
  }, [openId])

  function openForm(id: string) {
    setOpenId(id)
    // Already open: just take the keyboard there.
    if (id === openId) mainRef.current?.querySelector<HTMLElement>('#editHead')?.focus()
  }

  const open = actions.find((a) => a.id === openId)
  const confirmedCount = actions.filter((a) => a.confirmed).length
  const full = actions.length >= MAX_ACTIONS
  const pending = progress.total - progress.done

  /** Only a successful save changes what is shown. Resolves to what went wrong, or null when saved. */
  async function save(what: string, run: () => Promise<SaveActionResult>): Promise<SaveFailure | null> {
    setSaving(true)
    try {
      const result = await run()
      if (!result.ok) return { errors: result.errors, message: result.message }
      setRegister(result.register)
      setOpenId(null)
      const kept = result.register.actions
      setSaid(`${what}. ${kept.filter((a) => a.confirmed).length} of ${kept.length} confirmed.`)
      return null
    } catch {
      return { errors: {}, message: 'Could not save. Check your connection and try again.' }
    } finally {
      setSaving(false)
    }
  }

  return (
    <main ref={mainRef} className="page">
      <nav aria-label="Breadcrumb" className="crumbs">
        <Link to="/">Plans</Link> /{' '}
        <Link to="/plans/$planId" params={{ planId: plan.id }}>
          {plan.pbtName} {plan.year}
        </Link>{' '}
        /{' '}
        <Link to="/reviews/$reviewId/result" params={{ reviewId }}>
          Review #{review.number}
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
        <Notice tone="info">
          {pending} of {progress.total} items {pending === 1 ? 'is' : 'are'} not verified yet. The checks on this page use verified scores only.{' '}
          <Link to="/reviews/$reviewId/verify" params={{ reviewId }}>
            Continue verifying
          </Link>
        </Notice>
      )}

      {uncovered.length > 0 && (
        <Notice tone="warn">
          <div className="stack tight" style={{ gap: 8, alignItems: 'flex-start' }}>
            <span>
              <strong>Items scored 0–2 with no action:</strong> {uncovered.join(', ')}
            </span>
            <button type="button" className="btn small" data-open={NEW} disabled={full || saving} onClick={() => openForm(NEW)}>
              <Icon.plus />
              Add action
            </button>
            {full && <span>This review already has {MAX_ACTIONS} actions. Discard one before adding another.</span>}
          </div>
        </Notice>
      )}

      <LiveStatus>{said}</LiveStatus>

      <section className="card flush" aria-labelledby="listHead">
        <div className="card-head">
          <h2 id="listHead" tabIndex={-1} style={{ fontSize: 16 }}>
            Actions
          </h2>
        </div>
        {actions.length === 0 ? (
          <EmptyState title="No actions yet" />
        ) : (
        <DataTable label="Actions" minWidth={1040} columns={[{ label: '#' }, { label: 'Addresses' }, { label: 'Action', width: '30%' }, { label: 'Owner' }, { label: 'Deadline' }, { label: 'Indicator' }, { label: 'Status' }, { label: 'Officer' }]}>
              {actions.map((a, i) => {
                const gaps = a.criticalGaps.filter((g) => !g.pending).map((g) => g.code)
                const pendingGaps = a.criticalGaps.filter((g) => g.pending).map((g) => g.code)
                return (
                  <tr role="row" key={a.id} className={a.id === openId ? 'highlight' : ''}>
                    <Cell label="#" style={{ fontWeight: 700 }}>{i + 1}</Cell>
                    <Cell label="Addresses">
                      <div className="stack tight" style={{ gap: 4, alignItems: 'flex-start' }}>
                        {gaps.length > 0 && <Pill tone="red">{gaps.join(' · ')}</Pill>}
                        {pendingGaps.length > 0 && <Pill tone="grey">{pendingGaps.join(' · ')} not verified</Pill>}
                        <span style={{ fontSize: 13, color: 'var(--text-2)' }}>{a.criteriaAddressed.join(', ') || 'No items'}</span>
                        {a.raisedItems.length > 0 && <Pill tone="amber">Items now scored 3+: {a.raisedItems.join(', ')}</Pill>}
                      </div>
                    </Cell>
                    <Cell label="Action">{a.description}</Cell>
                    <Cell label="Owner" style={{ color: isPlaceholderOwner(a.owner) ? 'var(--orange-text)' : undefined }}>{a.owner}</Cell>
                    <Cell label="Deadline" style={{ whiteSpace: 'nowrap' }}>{a.deadline ? formatDate(a.deadline) : <span className="hint">Not set</span>}</Cell>
                    <Cell label="Indicator" style={{ color: 'var(--text-2)' }}>{a.indicator}</Cell>
                    <Cell label="Status">
                      <Pill tone={STATUS_TONE[a.status]}>{a.status}</Pill>
                    </Cell>
                    <Cell label="Officer">
                      {a.confirmed ? (
                        <div className="stack tight" style={{ gap: 4 }}>
                          <span className="done-line" style={{ fontSize: 13 }}>
                            <Icon.check /> Confirmed
                          </span>
                          <button type="button" className="btn ghost small" style={{ padding: 0, justifyContent: 'flex-start' }} data-open={a.id} aria-label={`Edit action ${i + 1}`} disabled={saving} onClick={() => openForm(a.id)}>
                            Edit
                          </button>
                        </div>
                      ) : (
                        <button type="button" className="btn small outline-accent" data-open={a.id} aria-label={`Review draft of action ${i + 1}`} disabled={saving} onClick={() => openForm(a.id)}>
                          Review draft
                        </button>
                      )}
                    </Cell>
                  </tr>
                )
              })}
            </DataTable>
        )}
      </section>

      {openId === NEW && (
        <ActionEditor
          key={NEW}
          action={null}
          number={null}
          uncovered={uncovered}
          onClose={() => setOpenId(null)}
          onSave={(fields, criteriaAddressed) => save('Action added', () => addAction({ data: { reviewId, input: { ...fields, criteriaAddressed } } }))}
        />
      )}
      {open && (
        <ActionEditor
          key={open.id}
          action={open}
          number={actions.indexOf(open) + 1}
          uncovered={[]}
          onClose={() => setOpenId(null)}
          onSave={(fields) => save('Action saved', () => updateAction({ data: { id: open.id, changes: { ...changedFields(open, fields), confirmed: true } } }))}
          onDiscard={() => save('Action discarded', () => discardAction({ data: { id: open.id } }))}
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
  const formRef = useRef<HTMLElement>(null)

  useEffect(() => focusFirstInvalid(formRef.current), [errors])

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
    <section ref={formRef} className="card selected" aria-labelledby="editHead" aria-busy={locked}>
      <div className="row between">
        <h2 id="editHead" tabIndex={-1}>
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
                  aria-invalid={errors.criteriaAddressed ? true : undefined}
                  aria-describedby={errors.criteriaAddressed ? 'criteriaError' : undefined}
                  type="checkbox"
                  checked={criteria.includes(id)}
                  onChange={(e) => setCriteria(e.target.checked ? [...criteria, id] : criteria.filter((c) => c !== id))}
                />
                {id} {findItem(id)?.title}
              </label>
            ))}
          </fieldset>
          {errors.criteriaAddressed && (
            <span id="criteriaError" className="error">
              {errors.criteriaAddressed}
            </span>
          )}
        </div>
      )}
      <Field label="Action" error={errors.description}>
            {(control) => <textarea {...control} rows={2} value={form.description} maxLength={ACTION_LIMITS.description} disabled={locked} onChange={set('description')} />}
          </Field>
      <div className="grid-auto">
        <Field label="Owner" error={errors.owner}>
            {(control) => <input {...control} value={form.owner} maxLength={ACTION_LIMITS.owner} disabled={locked} onChange={set('owner')} placeholder="Department or post" />}
          </Field>
        <Field label="Deadline" error={errors.deadline}>
            {(control) => <input {...control} type="date" value={form.deadline ?? ''} disabled={locked} onChange={(e) => setForm({ ...form, deadline: e.target.value || null })} />}
          </Field>
        <Field label="Status">
            {(control) => (
            <select {...control} value={form.status} disabled={locked} onChange={(e) => setForm({ ...form, status: e.target.value as ActionStatus })}>
            {ACTION_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
            )}
          </Field>
      </div>
      <div className="grid-auto" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
        <Field label="Resources" error={errors.resources}>
            {(control) => <input {...control} value={form.resources} maxLength={ACTION_LIMITS.resources} disabled={locked} onChange={set('resources')} placeholder="Staff, budget, equipment" />}
          </Field>
        <Field label="Indicator" error={errors.indicator}>
            {(control) => <input {...control} value={form.indicator} maxLength={ACTION_LIMITS.indicator} disabled={locked} onChange={set('indicator')} />}
          </Field>
      </div>
      <SaveError>{message}</SaveError>
      {askDiscard && onDiscard ? (
        <div className="row">
          <span style={{ fontSize: 14, fontWeight: 600 }}>Discard this confirmed action? It will leave the register and the CSV.</span>
          <BusyButton className="btn danger" onClick={() => void run('discard', onDiscard)} busy={locked} busyLabel="Discarding…">
            Yes, discard
          </BusyButton>
          <button type="button" className="btn" autoFocus disabled={locked} onClick={() => setAskDiscard(false)}>
            Keep it
          </button>
        </div>
      ) : (
        <div className="row">
          <BusyButton className="btn primary" onClick={submit} disabled={busy === 'discard'} busy={busy === 'save'} busyLabel="Saving…">
            {!action ? 'Save action' : confirmed ? 'Save changes' : 'Confirm action'}
          </BusyButton>
          <button type="button" className="btn" onClick={onClose} disabled={locked}>
            Cancel
          </button>
          {onDiscard && (
            <BusyButton
              className="btn danger"
              disabled={busy === 'save'}
              onClick={() => (confirmed ? setAskDiscard(true) : void run('discard', onDiscard))}
              busy={busy === 'discard'}
              busyLabel="Discarding…"
            >
              {confirmed ? 'Discard action' : 'Discard draft'}
            </BusyButton>
          )}
        </div>
      )}
    </section>
  )
}
