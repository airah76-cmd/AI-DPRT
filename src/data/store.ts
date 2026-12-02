// Temporary in-browser store. Every change is also written to an audit log.
// Build step 2 replaces this with Neon PostgreSQL + Drizzle (server functions);
// until then, changes reset when the page reloads.
import { useSyncExternalStore } from 'react'
import type { Score } from '../scoring'
import { RUBRIC_VERSION } from '../rubric'
import type { Action, AuditEntry, CriterionScore, Plan, Review } from './types'
import { TO_BE_CONFIRMED } from './types'
import { SAMPLE_ACTIONS, SAMPLE_PLANS, SAMPLE_REVIEWS, SAMPLE_SCORES, draftActions, scoresFromAi } from './sample'

export type State = {
  plans: Plan[]
  reviews: Review[]
  scores: CriterionScore[]
  actions: Action[]
  audit: AuditEntry[]
}

const initialState: State = {
  plans: SAMPLE_PLANS,
  reviews: SAMPLE_REVIEWS,
  scores: SAMPLE_SCORES,
  actions: SAMPLE_ACTIONS,
  audit: [],
}

let state = initialState
const listeners = new Set<() => void>()

function setState(next: State) {
  state = next
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useStore<T>(select: (s: State) => T): T {
  const snapshot = useSyncExternalStore(subscribe, () => state, () => initialState)
  return select(snapshot)
}

let counter = 0
const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(counter++).toString(36)}`
const now = () => new Date().toISOString()
const show = (v: Score | undefined) => (v === undefined ? null : v === null ? 'N/A' : String(v))

function log(entity: AuditEntry['entity'], entityId: string, field: string, oldValue: string | null, newValue: string | null): AuditEntry {
  return { id: newId('log'), entity, entityId, field, oldValue, newValue, changedAt: now() }
}

// ---------- plans ----------
export function addPlan(input: Omit<Plan, 'id' | 'createdAt'>): string {
  const id = newId('plan')
  const plan: Plan = { ...input, id, createdAt: now() }
  setState({ ...state, plans: [...state.plans, plan], audit: [...state.audit, log('plan', id, 'created', null, plan.title)] })
  return id
}

// ---------- reviews ----------
/** Simulated AI review: copies the sample AI draft with every item pending. Real Gemini call arrives in build step 4. */
export function createSampleAiReview(planId: string): string {
  const id = newId('review')
  const review: Review = {
    id,
    planId,
    rubricVersion: RUBRIC_VERSION,
    promptVersion: 'review-v1',
    modelName: 'sample (no AI yet)',
    createdAt: now(),
    aiMissingDocuments: ['Lampiran A–V'],
    aiPolicyReference: 'Arahan MKN No. 20',
    policyReferenceLocation: 'p.2',
    policyConfirmed: false,
  }
  setState({
    ...state,
    reviews: [...state.reviews, review],
    scores: [...state.scores, ...scoresFromAi(id, () => 'pending')],
    // A fresh AI draft: every action unconfirmed, owner and deadline left for the officer.
    actions: [
      ...state.actions,
      ...draftActions(id).map((a) => ({ ...a, confirmed: false, owner: TO_BE_CONFIRMED, deadline: '', status: 'Not started' as const })),
    ],
    audit: [...state.audit, log('review', id, 'created', null, 'AI draft')],
  })
  return id
}

export function confirmPolicy(reviewId: string, value: string) {
  setState({
    ...state,
    reviews: state.reviews.map((r) => (r.id === reviewId ? { ...r, aiPolicyReference: value, policyConfirmed: true } : r)),
    audit: [...state.audit, log('review', reviewId, 'policy_reference', null, value)],
  })
}

// ---------- scores ----------
export function acceptScore(reviewId: string, criterionId: string) {
  const entries: AuditEntry[] = []
  const scores = state.scores.map((s) => {
    if (s.reviewId !== reviewId || s.criterionId !== criterionId) return s
    entries.push(log('criterion_score', `${reviewId}/${criterionId}`, 'status', s.status, 'accepted'))
    return { ...s, finalScore: s.aiScore, finalNote: s.aiNote, status: 'accepted' as const }
  })
  setState({ ...state, scores, audit: [...state.audit, ...entries] })
}

export function editScore(reviewId: string, criterionId: string, finalScore: Score, finalNote: string) {
  const entries: AuditEntry[] = []
  const scores = state.scores.map((s) => {
    if (s.reviewId !== reviewId || s.criterionId !== criterionId) return s
    const id = `${reviewId}/${criterionId}`
    entries.push(log('criterion_score', id, 'final_score', show(s.finalScore ?? s.aiScore), show(finalScore)))
    entries.push(log('criterion_score', id, 'final_note', s.finalNote || s.aiNote, finalNote))
    return { ...s, finalScore, finalNote, status: 'edited' as const }
  })
  setState({ ...state, scores, audit: [...state.audit, ...entries] })
}

// ---------- actions ----------
export function saveAction(id: string, changes: Partial<Action>) {
  const entries: AuditEntry[] = []
  const actions = state.actions.map((a) => {
    if (a.id !== id) return a
    for (const [k, v] of Object.entries(changes)) {
      const old = (a as Record<string, unknown>)[k]
      if (String(old) !== String(v)) entries.push(log('action', id, k, String(old ?? ''), String(v ?? '')))
    }
    return { ...a, ...changes }
  })
  setState({ ...state, actions, audit: [...state.audit, ...entries] })
}

export function discardAction(id: string) {
  setState({ ...state, actions: state.actions.filter((a) => a.id !== id), audit: [...state.audit, log('action', id, 'discarded', 'draft', null)] })
}

// ---------- selectors ----------
export const scoresFor = (s: State, reviewId: string) => s.scores.filter((x) => x.reviewId === reviewId)
export const actionsFor = (s: State, reviewId: string) =>
  s.actions.filter((a) => a.reviewId === reviewId).sort((a, b) => a.sortOrder - b.sortOrder)
export const reviewsFor = (s: State, planId: string) =>
  s.reviews.filter((r) => r.planId === planId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))

export function progress(scores: CriterionScore[]) {
  const done = scores.filter((s) => s.status !== 'pending').length
  return { done, total: scores.length, complete: scores.length > 0 && done === scores.length }
}

/** Final scores where verified, AI scores where still pending (for a provisional result). */
export function scoreMap(scores: CriterionScore[]): Record<string, Score> {
  return Object.fromEntries(scores.map((s) => [s.criterionId, s.status === 'pending' ? s.aiScore : (s.finalScore ?? null)]))
}
