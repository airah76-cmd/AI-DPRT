import type { Score } from '../scoring'

export type Plan = {
  id: string
  pbtName: string
  title: string
  year: number
  planText: string
  missingDocuments: string[]
  createdAt: string
}

export type Review = {
  id: string
  planId: string
  rubricVersion: string
  promptVersion: string
  modelName: string
  createdAt: string
  aiMissingDocuments: string[]
  aiPolicyReference: string | null
  policyReferenceLocation: string | null
  policyConfirmed: boolean
}

export type ScoreStatus = 'pending' | 'accepted' | 'edited'
export type QuoteCheck = 'found' | 'page-mismatch' | 'none'

export type CriterionScore = {
  reviewId: string
  criterionId: string
  aiScore: Score
  aiQuote: string
  aiLocation: string
  aiNote: string
  linkedAgency: string | null
  quoteCheck: QuoteCheck
  quoteCheckNote: string
  finalScore: Score | undefined
  finalNote: string
  status: ScoreStatus
}

export type ActionStatus = 'Not started' | 'In progress' | 'Done'

export type Action = {
  id: string
  reviewId: string
  criteriaAddressed: string[]
  description: string
  owner: string
  deadline: string
  resources: string
  indicator: string
  status: ActionStatus
  confirmed: boolean
  sortOrder: number
}

export type AuditEntry = {
  id: string
  entity: 'criterion_score' | 'action' | 'plan' | 'review'
  entityId: string
  field: string
  oldValue: string | null
  newValue: string | null
  changedAt: string
}

export const TO_BE_CONFIRMED = 'To be confirmed by PBT'
