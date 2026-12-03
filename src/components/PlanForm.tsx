// The plan form shared by New plan and Edit plan details (ticket 11), so both
// have the same fields and the same rules.
import { useState, type FormEvent, type ReactNode } from 'react'
import { countPages } from '../lib/format'
import { fieldErrors, newPlanSchema, type NewPlan, type PlanFieldErrors } from '../lib/plan-schema'
import { Icon } from './ui'

/** What went wrong with a save; null when it worked. */
export type SaveProblem = { errors: PlanFieldErrors; message?: string } | null

export function PlanForm({
  initial,
  submitLabel,
  cancel,
  save,
}: {
  initial?: NewPlan
  submitLabel: string
  cancel: ReactNode
  /** Saves the checked values and leaves the page. Throws if the server cannot be reached. */
  save: (values: NewPlan) => Promise<SaveProblem>
}) {
  const [pbtName, setPbtName] = useState(initial?.pbtName ?? '')
  const [title, setTitle] = useState(initial?.title ?? '')
  const [year, setYear] = useState(initial ? String(initial.year) : '')
  const [missing, setMissing] = useState<string[]>(initial?.missingDocuments ?? [])
  const [newDoc, setNewDoc] = useState('')
  const [planText, setPlanText] = useState(initial?.planText ?? '')
  const [errors, setErrors] = useState<PlanFieldErrors>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const pages = countPages(planText)

  function addDoc() {
    const v = newDoc.trim()
    if (v && !missing.includes(v)) setMissing([...missing, v])
    setNewDoc('')
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    setSaveError(null)
    // Same rules as the server, so most mistakes show without a round trip.
    const checked = newPlanSchema.safeParse({
      pbtName,
      title,
      year: year.trim() === '' ? Number.NaN : Number(year.trim()),
      planText,
      missingDocuments: missing,
    })
    if (!checked.success) {
      setErrors(fieldErrors(checked.error))
      return
    }
    setErrors({})
    setSaving(true)
    try {
      const problem = await save(checked.data)
      if (problem) {
        setErrors(problem.errors)
        setSaveError(problem.message ?? null)
        setSaving(false)
      }
    } catch {
      setSaveError('The plan was not saved. Check your connection and try again.')
      setSaving(false)
    }
  }

  return (
    <>
      <div role="note" className="banner info">
        <Icon.info />
        <span>
          <strong>Public or dummy plans only.</strong> The plan text is sent to the Anthropic Claude API, which is outside MyGovUC. Do not
          paste confidential or unpublished plans.
        </span>
      </div>

      <form className="stack" style={{ gap: 24 }} onSubmit={submit} noValidate aria-busy={saving}>
        <section className="card" aria-labelledby="s1">
          <h2 id="s1">1. Plan details</h2>
          <div className="grid-auto">
            <label className="field">
              PBT name
              <input value={pbtName} onChange={(e) => setPbtName(e.target.value)} placeholder="e.g. Majlis Bandaraya Seberang Perai" />
              {errors.pbtName && <span className="error">{errors.pbtName}</span>}
            </label>
            <label className="field">
              Year
              <input value={year} onChange={(e) => setYear(e.target.value)} inputMode="numeric" placeholder="e.g. 2018" />
              {errors.year && <span className="error">{errors.year}</span>}
            </label>
          </div>
          <label className="field">
            Plan title
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Pelan Pengurusan Bencana" />
            {errors.title && <span className="error">{errors.title}</span>}
          </label>
        </section>

        <section className="card" aria-labelledby="s2">
          <div className="stack tight">
            <h2 id="s2">2. Documents not provided</h2>
            <p className="hint">
              Annexes (Lampiran), SOPs (Perintah Tetap Operasi) or district plans the plan refers to but you are not pasting. Scores may
              be understated without them.
            </p>
          </div>
          {missing.length > 0 && (
            <ul className="chips">
              {missing.map((m) => (
                <li key={m}>
                  {m}
                  <button type="button" className="icon-btn" aria-label={`Remove ${m}`} onClick={() => setMissing(missing.filter((x) => x !== m))}>
                    <Icon.close />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="row" style={{ alignItems: 'flex-end' }}>
            <label className="field" style={{ flex: '1 1 280px' }}>
              Add a document
              <input
                value={newDoc}
                onChange={(e) => setNewDoc(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addDoc()
                  }
                }}
                placeholder="e.g. Perintah Tetap Operasi Banjir"
              />
            </label>
            <button type="button" className="btn" onClick={addDoc}>
              Add
            </button>
          </div>
          {errors.missingDocuments && <span className="error">{errors.missingDocuments}</span>}
        </section>

        <section className="card" aria-labelledby="s3">
          <div className="stack tight">
            <h2 id="s3">3. Plan text</h2>
            <p className="hint">
              Paste the full text. Start each page with a marker like <code>[p.12]</code> so quotes can be traced to pages.
            </p>
          </div>
          <label className="field">
            Plan text with page markers
            <textarea className="mono" rows={12} value={planText} onChange={(e) => setPlanText(e.target.value)} placeholder={'[p.1]\n...\n[p.2]\n...'} />
            {errors.planText && <span className="error">{errors.planText}</span>}
          </label>
          <div className="row hint">
            {pages.count > 0 ? (
              <span className="done-line" style={{ fontSize: 13 }}>
                <Icon.check />
                {pages.count} page markers found ([p.{pages.first}] to [p.{pages.last}])
              </span>
            ) : (
              <span>No page markers found yet</span>
            )}
            <span>{planText.length.toLocaleString('en-GB')} characters</span>
          </div>
        </section>

        {saveError && (
          <div role="alert" className="banner warn">
            <Icon.warn />
            <span>{saveError}</span>
          </div>
        )}

        <div className="row end">
          {cancel}
          <button type="submit" className="btn primary" disabled={saving}>
            {saving ? 'Saving…' : submitLabel}
          </button>
        </div>
      </form>
    </>
  )
}
