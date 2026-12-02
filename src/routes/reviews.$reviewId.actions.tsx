import { useState } from 'react'
import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { Icon, Pill, SampleDataNote } from '../components/ui'
import { findItem } from '../rubric'
import { actionsFor, discardAction, saveAction, scoreMap, scoresFor, useStore } from '../data/store'
import { TO_BE_CONFIRMED, type Action, type ActionStatus } from '../data/types'
import { downloadCsv, formatDate } from '../lib/format'

export const Route = createFileRoute('/reviews/$reviewId/actions')({
  component: ActionsPage,
})

const STATUSES: ActionStatus[] = ['Not started', 'In progress', 'Done']
const STATUS_TONE: Record<ActionStatus, 'grey' | 'blue' | 'green'> = { 'Not started': 'grey', 'In progress': 'blue', Done: 'green' }

function ActionsPage() {
  const { reviewId } = Route.useParams()
  const review = useStore((s) => s.reviews.find((r) => r.id === reviewId))
  const plan = useStore((s) => s.plans.find((p) => p.id === review?.planId))
  const actions = useStore((s) => actionsFor(s, reviewId))
  const finals = useStore((s) => scoreMap(scoresFor(s, reviewId)))
  const [openId, setOpenId] = useState<string | null>(() => actions.find((a) => !a.confirmed)?.id ?? null)

  if (!review || !plan) throw notFound()

  const open = actions.find((a) => a.id === openId)
  const confirmedCount = actions.filter((a) => a.confirmed).length

  // An action is worth re-checking if every item it addresses is now scored 3 or more.
  const outdated = (a: Action) =>
    a.criteriaAddressed.every((id) => {
      const v = finals[id]
      return typeof v === 'number' && v >= 3
    })

  function exportCsv() {
    downloadCsv(
      `ai-dprt-actions-${plan!.id}-${reviewId}.csv`,
      ['no', 'criteria_addressed', 'critical_gaps', 'description', 'owner', 'deadline', 'resources', 'indicator', 'status', 'confirmed_by_officer'],
      actions.map((a, i) => [
        i + 1,
        a.criteriaAddressed.join(' '),
        gapsOf(a).join(' '),
        a.description,
        a.owner,
        a.deadline,
        a.resources,
        a.indicator,
        a.status,
        a.confirmed ? 'yes' : 'no (AI draft)',
      ]),
    )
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
            AI-drafted actions for items scored 0–2, critical gaps first. Confirm each one.{' '}
            <strong style={{ color: 'var(--text)' }}>
              {confirmedCount} of {actions.length} confirmed.
            </strong>
          </p>
        </div>
        <button type="button" className="btn primary" onClick={exportCsv}>
          <Icon.download />
          Export actions CSV
        </button>
      </div>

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
              {actions.map((a, i) => {
                const gaps = gapsOf(a)
                return (
                  <tr key={a.id} className={a.id === openId ? 'highlight' : ''}>
                    <td style={{ fontWeight: 700 }}>{i + 1}</td>
                    <td>
                      <div className="stack tight" style={{ gap: 4, alignItems: 'flex-start' }}>
                        {gaps.length > 0 && <Pill tone="red">{gaps.join(' · ')}</Pill>}
                        <span style={{ fontSize: 13, color: 'var(--text-2)' }}>{a.criteriaAddressed.join(', ')}</span>
                        {outdated(a) && <Pill tone="amber">Items now scored 3+</Pill>}
                      </div>
                    </td>
                    <td>{a.description}</td>
                    <td style={{ color: a.owner === TO_BE_CONFIRMED ? 'var(--orange-text)' : undefined }}>{a.owner}</td>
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
                          <button type="button" className="btn ghost small" style={{ padding: 0, justifyContent: 'flex-start' }} onClick={() => setOpenId(a.id)}>
                            Edit
                          </button>
                        </div>
                      ) : (
                        <button type="button" className="btn small outline-accent" onClick={() => setOpenId(a.id)}>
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

      {open && <ActionEditor key={open.id} action={open} number={actions.indexOf(open) + 1} onClose={() => setOpenId(null)} />}
      <SampleDataNote />
    </main>
  )
}

function gapsOf(a: Action) {
  return a.criteriaAddressed.map((id) => findItem(id)?.criticalGap).filter((x): x is string => !!x)
}

function ActionEditor({ action, number, onClose }: { action: Action; number: number; onClose: () => void }) {
  const [form, setForm] = useState({
    description: action.description,
    owner: action.owner === TO_BE_CONFIRMED ? '' : action.owner,
    deadline: action.deadline,
    resources: action.resources,
    indicator: action.indicator,
    status: action.status,
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value })

  function confirm() {
    const errs: Record<string, string> = {}
    if (!form.description.trim()) errs.description = 'Describe the action.'
    if (!form.owner.trim()) errs.owner = 'Name the owner (department or post).'
    if (!form.deadline) errs.deadline = 'Set a deadline.'
    if (!form.indicator.trim()) errs.indicator = 'Add an indicator.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    saveAction(action.id, { ...form, status: form.status as ActionStatus, confirmed: true })
    onClose()
  }

  return (
    <section className="card selected" aria-labelledby="editHead">
      <div className="row between">
        <h2 id="editHead">
          {action.confirmed ? 'Edit' : 'Confirm'} action {number}{' '}
          <span style={{ fontWeight: 500, color: 'var(--muted)', fontSize: 14 }}>· addresses {action.criteriaAddressed.join(', ')}</span>
        </h2>
        <Pill tone={action.confirmed ? 'green' : 'grey'}>{action.confirmed ? 'Confirmed' : 'AI draft'}</Pill>
      </div>
      <label className="field">
        Action
        <textarea rows={2} value={form.description} onChange={set('description')} />
        {errors.description && <span className="error">{errors.description}</span>}
      </label>
      <div className="grid-auto">
        <label className="field">
          Owner
          <input value={form.owner} onChange={set('owner')} placeholder="Department or post" />
          {errors.owner && <span className="error">{errors.owner}</span>}
        </label>
        <label className="field">
          Deadline
          <input type="date" value={form.deadline} onChange={set('deadline')} />
          {errors.deadline && <span className="error">{errors.deadline}</span>}
        </label>
        <label className="field">
          Status
          <select value={form.status} onChange={set('status')}>
            {STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid-auto" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
        <label className="field">
          Resources
          <input value={form.resources} onChange={set('resources')} placeholder="Staff, budget, equipment" />
        </label>
        <label className="field">
          Indicator
          <input value={form.indicator} onChange={set('indicator')} />
          {errors.indicator && <span className="error">{errors.indicator}</span>}
        </label>
      </div>
      <div className="row">
        <button type="button" className="btn primary" onClick={confirm}>
          {action.confirmed ? 'Save changes' : 'Confirm action'}
        </button>
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        {!action.confirmed && (
          <button
            type="button"
            className="btn danger"
            onClick={() => {
              discardAction(action.id)
              onClose()
            }}
          >
            Discard draft
          </button>
        )}
      </div>
    </section>
  )
}
