import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { ExportButton } from '../components/ExportButton'
import { ReviewNotFound } from '../components/plan-pages'
import { Cell, DataTable } from '../components/DataTable'
import { Field } from '../components/Field'
import { DimensionRadar, ScoreGauge, weightShare } from '../components/result-charts'
import { BusyButton, LiveStatus, Notice, PageLoadError, PageLoading, SaveError } from '../components/states'
import { Icon, Pill, ScoreChip } from '../components/ui'
import { findItem } from '../rubric'
import { formatScore, type Rating } from '../scoring'
import { POLICY_MAX, checkPolicy, type GapEvidence, type ItemResult, type MissingDocument, type WhoDecided } from '../lib/result-view'
import { scoreLabel } from '../lib/format'
import { confirmPolicy, correctPolicy, getResult, type PolicyState, type SavePolicyResult } from '../server/results'

export const Route = createFileRoute('/reviews/$reviewId/result')({
  loader: async ({ params }) => {
    const detail = await getResult({ data: { reviewId: params.reviewId } })
    if (!detail) throw notFound()
    return detail
  },
  // Always loaded fresh: never an older result after a change on Verify, and
  // hovering a link to this page does not save the score.
  preload: false,
  gcTime: 0,
  head: () => ({ meta: [{ title: 'Review result — AI-DPRT' }] }),
  component: ResultPage,
  pendingComponent: () => <PageLoading label="Loading result…" />,
  errorComponent: () => <PageLoadError what="this result" />,
  notFoundComponent: ReviewNotFound,
})

const itemLabel = (i: ItemResult) => (i.pending ? '–' : scoreLabel(i.score))

/** Officer = teal badge, AI = blue badge (ticket 14). */
const OfficerBadge = () => <Pill tone="teal">Officer</Pill>
const AiBadge = () => <Pill tone="blue">AI</Pill>

const SOURCE_BADGES: Record<MissingDocument['source'], { badges: ReactNode; label: string }> = {
  officer: { badges: <OfficerBadge />, label: 'listed by officer' },
  ai: { badges: <AiBadge />, label: 'found by AI' },
  both: {
    badges: (
      <>
        <AiBadge /> <OfficerBadge />
      </>
    ),
    label: 'found by AI and officer',
  },
}

const RATINGS: Rating[] = ['Initial', 'Developing', 'Established', 'Strong']

const RATING_STYLE: Record<Rating, { bg: string; fg: string }> = {
  Initial: { bg: 'var(--crit-bg)', fg: 'var(--crit-text)' },
  Developing: { bg: 'var(--warn-bg)', fg: 'var(--warn-text)' },
  Established: { bg: 'var(--accent-soft)', fg: 'var(--accent-dark)' },
  Strong: { bg: 'var(--ok-bg)', fg: 'var(--ok-text)' },
}

const RATING_RANGE: Record<Rating, string> = { Initial: 'Initial 0–39', Developing: 'Dev. 40–59', Established: 'Est. 60–79', Strong: 'Strong 80+' }

const pct = (n: number) => `${Math.round(n)}%`

function ResultPage() {
  const { reviewId } = Route.useParams()
  const { review, plan, result, missingDocuments, policy, evidence, decided } = Route.useLoaderData()
  const { progress: p, working: r, itemsByDimension, criticalNotGaps, criticalPending } = result
  const rs = RATING_STYLE[r.rating]
  const left = p.total - p.done
  // Nothing verified: there is no score to show, not a score of 0.
  const none = p.done === 0
  const [showTable, setShowTable] = useState(false)

  return (
    <main className="page">
      <nav aria-label="Breadcrumb" className="crumbs">
        <Link to="/">Plans</Link> /{' '}
        <Link to="/plans/$planId" params={{ planId: plan.id }}>
          {plan.pbtName} {plan.year}
        </Link>{' '}
        / Review #{review.number} / Result
      </nav>

      <div className="page-head">
        <div className="titles">
          <h1>Review result</h1>
          <ul className="meta-chips" aria-label="About this result">
            <li>
              <Pill tone={p.complete ? 'teal' : 'amber'}>
                {p.done} of {p.total} verified by officer
              </Pill>
            </li>
            <li>
              <Pill tone="grey">Rubric {review.rubricVersion}</Pill>
            </li>
            <li>
              <Pill tone="grey">{review.kind === 'manual' ? 'Scored manually' : `Prompt ${review.promptVersion}`}</Pill>
            </li>
          </ul>
        </div>
        <div className="row">
          <ExportButton reviewId={reviewId} kind="review" className="btn" />
          <Link to="/reviews/$reviewId/actions" params={{ reviewId }} className="btn primary">
            Action register →
          </Link>
        </div>
      </div>

      {!p.complete && (
        <Notice tone="warn">
          <strong>Provisional result.</strong> {left} {left === 1 ? 'item is' : 'items are'} not verified yet and not counted, so the score,
          rating and critical gaps may change. Nothing is saved as the final result.{' '}
          <Link to="/reviews/$reviewId/verify" params={{ reviewId }}>
            Continue verifying
          </Link>
        </Notice>
      )}

      <div className="result-top">
        <section className="card" aria-labelledby="scoreHead">
          <h2 id="scoreHead" className="card-title">
            Overall score
          </h2>
          <ScoreGauge score={none ? null : r.overall} label={formatScore(r.overall)} color={rs.fg} />
          <div className="center">
            {none ? (
              <span className="hint">Not rated yet</span>
            ) : (
              <span className="pill rating-pill" style={{ background: rs.bg, color: rs.fg }}>
                {r.rating}
                {!p.complete && ' (provisional)'}
              </span>
            )}
          </div>
          <div className="rating-scale" aria-hidden="true">
            {RATINGS.map((k) => (
              <span key={k} className={!none && k === r.rating ? 'on' : ''} style={{ background: RATING_STYLE[k].bg, color: RATING_STYLE[k].fg }}>
                {RATING_RANGE[k]}
              </span>
            ))}
          </div>
        </section>

        <section className="card" aria-labelledby="radarHead">
          <h2 id="radarHead" className="card-title">
            Strength by dimension
          </h2>
          <p className="hint">Points earned as a share of each dimension's weight.</p>
          <DimensionRadar dimensions={r.dimensions} />
          <ol className="radar-key">
            {r.dimensions.map((d) => {
              const share = weightShare(d)
              return (
                <li key={d.id}>
                  <span className="radar-num" aria-hidden="true">
                    {d.id}
                  </span>
                  <span className="grow">{d.title}</span>
                  <strong>{share === null ? 'not scored' : pct(share)}</strong>
                </li>
              )
            })}
          </ol>
        </section>

        <section className="card" aria-labelledby="gapCountHead">
          <h2 id="gapCountHead" className="card-title">
            Critical gaps
          </h2>
          <span className="big-number" style={{ color: r.criticalGaps.length ? 'var(--crit-text)' : criticalPending.length ? undefined : 'var(--ok-text)' }}>
            {r.criticalGaps.length}
            <small> of 8</small>
          </span>
          <p style={{ fontSize: 14, color: 'var(--text-2)' }}>
            {r.criticalGaps.length === 0
              ? criticalPending.length > 0
                ? `No critical gaps found so far; ${criticalPending.length} of 8 critical items not verified yet.`
                : 'No critical gaps, so the cap rule does not apply.'
              : r.capped
                ? `Cap rule applied: the score alone would rate ${r.baseRating}, but with critical gaps the rating can be no higher than Developing.`
                : `Cap rule: rating can be no higher than Developing. Base rating is already ${r.baseRating}, so no change.`}
          </p>
          <WhoDecidedList kind={review.kind} decided={decided} />
        </section>
      </div>

      <section className="stack" aria-labelledby="fixHead">
        <div className="section-head">
          <h2 id="fixHead">Fix these first</h2>
          <span className="hint">Critical items scored 0 or 1</span>
        </div>
        {r.criticalGaps.length === 0 ? (
          <p className="card hint">{criticalPending.length > 0 ? 'No critical gaps found so far.' : 'No critical gaps.'}</p>
        ) : (
          <ul className="fix-grid">
            {r.criticalGaps.map((g) => (
              <FixCard key={g.id} gap={g} evidence={evidence[g.id]} planId={plan.id} reviewId={reviewId} />
            ))}
          </ul>
        )}
        {criticalNotGaps.length > 0 && (
          <p className="hint">
            Not gaps: {criticalNotGaps.map((i) => `${i.code} (${i.id} scored ${i.score}${i.linkedAgency ? `, linked to ${i.linkedAgency}` : ''})`).join(', ')}.
          </p>
        )}
        {criticalPending.length > 0 && <p className="hint">Not verified yet: {criticalPending.map((i) => `${i.code} (${i.id})`).join(', ')}.</p>}
        {r.criticalNotApplicable.length > 0 && (
          <p className="hint" style={{ color: 'var(--warn-text)', fontWeight: 600 }}>
            Critical items marked N/A (not counted as gaps; check the reason): {r.criticalNotApplicable.map((c) => `${c.code} (${c.id})`).join(', ')}.
          </p>
        )}
      </section>

      <section className="card" aria-labelledby="workHead">
        <div className="row between">
          <h2 id="workHead" className="card-title">
            Score by dimension
          </h2>
          <span className="hint">Points = (average ÷ 4) × weight · calculated in code, not by the AI</span>
        </div>
        <ul className="dim-bars">
          {r.dimensions.map((d) => {
            const share = weightShare(d)
            return (
              <li key={d.id}>
                <div className="row between dim-bar-label">
                  <span>
                    {d.id}. {d.title}
                  </span>
                  <span>{d.scored ? `${d.points.toFixed(1)} of ${d.weight} points` : `not scored · weight ${d.weight}`}</span>
                </div>
                <div className="dim-bar" aria-hidden="true">
                  <div style={{ width: `${share ?? 0}%` }} />
                </div>
              </li>
            )
          })}
        </ul>
        <div className="row between total-line">
          <strong>Overall score{!p.complete && ' (provisional)'}</strong>
          <strong>{none ? '–' : `${formatScore(r.overall)} / 100`}</strong>
        </div>
        <div>
          <button type="button" className="btn medium" aria-expanded={showTable} aria-controls="calcTable" onClick={() => setShowTable((v) => !v)}>
            {showTable ? 'Hide full table' : 'Show full table'}
          </button>
        </div>
        <div id="calcTable" className="calc-table" hidden={!showTable}>
          <p className="hint">N/A left out{!p.complete && ' · – = not verified yet'}</p>
          <DataTable label="How the score was calculated" minWidth={760} className="roomy" columns={[{ label: 'Dimension' }, { label: 'Final scores' }, { label: 'Average', num: true }, { label: 'Weight', num: true }, { label: 'Points', num: true }]}>
            {r.dimensions.map((d) => (
              <tr role="row" key={d.id}>
                <Cell label="Dimension" style={{ fontWeight: 600 }}>
                  {d.id}. {d.title}
                </Cell>
                <Cell label="Final scores" className="mono" style={{ color: 'var(--text-2)' }}>
                  {(itemsByDimension[d.id] ?? []).map(itemLabel).join(' ')}
                </Cell>
                <Cell label="Average" num>
                  {d.scored && d.average !== null ? d.average.toFixed(2) : 'not scored'}
                </Cell>
                <Cell label="Weight" num>
                  {d.weight}
                </Cell>
                <Cell label="Points" num style={{ fontWeight: 600 }}>
                  {d.scored ? d.points.toFixed(2) : '—'}
                </Cell>
              </tr>
            ))}
            <tr role="row" className="total">
              <td role="cell" colSpan={4}>
                Overall score{!p.complete && ' (provisional)'}
              </td>
              <Cell label="Overall score" num>
                {none ? '–' : formatScore(r.overall)}
              </Cell>
            </tr>
          </DataTable>
        </div>
      </section>

      <div className="result-bottom">
        <section className="card" style={{ padding: 20, gap: 10 }} aria-labelledby="mdHead">
          <div className="row between">
            <h2 id="mdHead" style={{ fontSize: 15 }}>
              Documents referred to but not provided
            </h2>
            <Pill tone={missingDocuments.length ? 'amber' : 'grey'}>{missingDocuments.length}</Pill>
          </div>
          {missingDocuments.length ? (
            <>
              <ul className="doc-list">
                {missingDocuments.map((d) => (
                  <li key={d.title}>
                    <span className="grow">{d.title}</span>
                    <span className="row tight-row">
                      {SOURCE_BADGES[d.source].badges}
                      <span className="sr-only">({SOURCE_BADGES[d.source].label})</span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="note-warn">Scores may be understated.</p>
            </>
          ) : (
            <p className="hint">None.</p>
          )}
        </section>

        <PolicyCard key={reviewId} reviewId={reviewId} initial={policy} />

        <section className="card" style={{ padding: 20, gap: 6 }} aria-labelledby="scHead">
          <h2 id="scHead" style={{ fontSize: 15 }}>
            Sense check
          </h2>
          <p style={{ fontSize: 14, color: 'var(--text-2)' }}>Earlier manual test of the Seberang Perai plan: 28/100, Initial (rubric v2.6, 26 items).</p>
        </section>
      </div>
    </main>
  )
}

function WhoDecidedList({ kind, decided }: { kind: 'ai' | 'manual'; decided: WhoDecided }) {
  return (
    <div className="who-decided">
      <h3 id="whoHead" style={{ fontSize: 14 }}>
        Who decided the scores
      </h3>
      <ul aria-labelledby="whoHead">
        <li>
          <AiBadge /> <span className="grow">drafted</span> <strong>{decided.aiDrafted}</strong>
        </li>
        {kind === 'manual' ? (
          <li>
            <OfficerBadge /> <span className="grow">scored</span> <strong>{decided.accepted + decided.changed}</strong>
          </li>
        ) : (
          <>
            <li>
              <OfficerBadge /> <span className="grow">accepted</span> <strong>{decided.accepted}</strong>
            </li>
            <li>
              <OfficerBadge /> <span className="grow">changed</span> <strong>{decided.changed}</strong>
            </li>
          </>
        )}
        {decided.pending > 0 && (
          <li>
            <Pill tone="amber">Pending</Pill> <span className="grow">not verified yet</span> <strong>{decided.pending}</strong>
          </li>
        )}
      </ul>
    </div>
  )
}

function FixCard({
  gap,
  evidence,
  planId,
  reviewId,
}: {
  gap: { id: string; code: string; score: number }
  evidence: GapEvidence | undefined
  planId: string
  reviewId: string
}) {
  const headId = `fix-${gap.id}`
  return (
    <li className="card fix-card">
      <div className="row between">
        <span className="row tight-row">
          <Pill tone="red">{gap.code}</Pill>
          <span className="mono hint">{gap.id}</span>
        </span>
        <span className="row tight-row">
          <span className="hint">Final score</span>
          <ScoreChip score={gap.score} />
        </span>
      </div>
      <h3 id={headId}>{findItem(gap.id)?.title ?? gap.id}</h3>
      {evidence?.quote ? (
        <>
          <div className="row tight-row">
            <AiBadge />
            <span className="hint">Evidence the AI quoted</span>
          </div>
          <blockquote className="quote">“{evidence.quote}”</blockquote>
          <p className="hint">
            {[evidence.section, evidence.page !== null ? `page ${evidence.page}` : ''].filter(Boolean).join(' · ') || 'No section or page given'}
          </p>
          {evidence.checkNote && <p className="note-warn">{evidence.checkNote}</p>}
          <Link to="/plans/$planId/text" params={{ planId }} hash={evidence.page !== null ? `page-${evidence.page}` : undefined} className="fix-link">
            {evidence.page !== null ? `Open plan text at page ${evidence.page} →` : 'Open plan text →'}
          </Link>
        </>
      ) : (
        <>
          <p style={{ fontSize: 14, fontWeight: 600 }}>No evidence found in the plan</p>
          <Link to="/reviews/$reviewId/actions" params={{ reviewId }} className="fix-link">
            Go to the action register →
          </Link>
        </>
      )}
    </li>
  )
}

function PolicyCard({ reviewId, initial }: { reviewId: string; initial: PolicyState }) {
  const [policy, setPolicy] = useState(initial)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [fieldError, setFieldError] = useState('')
  const [error, setError] = useState('')
  const [said, setSaid] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const cardRef = useRef<HTMLElement>(null)
  // The button pressed is replaced by the form (or the other way round), so move the keyboard along.
  const firstRender = useRef(true)
  useEffect(() => {
    if (firstRender.current) firstRender.current = false
    else if (editing) inputRef.current?.focus()
    else cardRef.current?.querySelector<HTMLElement>('[data-after-save]')?.focus()
  }, [editing, policy])

  /** Only a successful save changes what is shown. */
  async function save(run: () => Promise<SavePolicyResult>) {
    setSaving(true)
    setError('')
    setSaid('')
    try {
      const result = await run()
      if (result.ok) {
        setPolicy(result.policy)
        setEditing(false)
        setSaid('Policy reference saved and confirmed.')
      } else setError(result.error)
    } catch {
      setError('Could not save. Check your connection and try again.')
    }
    setSaving(false)
  }

  function saveCorrection() {
    // Same rule as the server; the server checks again.
    const checked = checkPolicy(draft)
    setFieldError(checked.ok ? '' : checked.error)
    if (!checked.ok) return inputRef.current?.focus()
    void save(() => correctPolicy({ data: { reviewId, value: checked.value } }))
  }

  function startEditing() {
    setDraft(policy.reference ?? '')
    setError('')
    setFieldError('')
    setEditing(true)
  }

  return (
    <section ref={cardRef} className="card" style={{ padding: 20, gap: 10 }} aria-labelledby="polHead" aria-busy={saving}>
      <h2 id="polHead" style={{ fontSize: 15 }}>
        Policy reference
      </h2>
      {editing ? (
        <>
          <Field label="Directive the plan cites" error={fieldError}>
            {(control) => <input {...control} ref={inputRef} value={draft} maxLength={POLICY_MAX} disabled={saving} onChange={(e) => setDraft(e.target.value)} />}
          </Field>
          <div className="row">
            <BusyButton className="btn primary medium" onClick={saveCorrection} busy={saving} busyLabel="Saving…">
              Save
            </BusyButton>
            <button
              type="button"
              className="btn medium"
              disabled={saving}
              onClick={() => {
                setEditing(false)
                setError('')
              }}
            >
              Cancel
            </button>
          </div>
        </>
      ) : (
        <>
          <span>
            {policy.reference ?? 'None found'} {policy.reference && policy.location && <span className="hint">· cited on {policy.location}</span>}
          </span>
          {policy.confirmed ? (
            <div className="row between">
              <span className="done-line">
                <Icon.check /> Confirmed by officer
              </span>
              <button type="button" className="btn ghost small" data-after-save onClick={startEditing}>
                Correct it
              </button>
            </div>
          ) : (
            <>
              <p className="hint">The app does not judge whether it is current. Please confirm.</p>
              <div className="row">
                <BusyButton
                  className="btn primary medium"
                  onClick={() => void save(() => confirmPolicy({ data: { reviewId, shown: policy.reference } }))}
                  busy={saving}
                  busyLabel="Saving…"
                >
                  Confirm
                </BusyButton>
                <button type="button" className="btn medium" data-after-save disabled={saving} onClick={startEditing}>
                  Correct it
                </button>
              </div>
            </>
          )}
        </>
      )}
      <SaveError>{error}</SaveError>
      <LiveStatus>{said}</LiveStatus>
    </section>
  )
}
