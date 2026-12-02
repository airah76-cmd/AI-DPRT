// Drizzle table definitions for the five v1 tables (ARCHITECTURE.md §5).
// Columns marked (+) / (+t) in §5 are included. Nothing cascades on delete:
// v1 never deletes plans, reviews, scores or actions (discard = a flag).
import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import type { Rating } from '../scoring'

// ---------- enums ----------

export const reviewKind = pgEnum('review_kind', ['ai', 'manual'])
export const scoreStatus = pgEnum('score_status', ['pending', 'accepted', 'edited'])
export const quoteCheck = pgEnum('quote_check', ['found', 'page-mismatch', 'none'])
export const actionStatus = pgEnum('action_status', ['Not started', 'In progress', 'Done'])
export const auditEntity = pgEnum('audit_entity', ['plan', 'review', 'criterion_score', 'action'])

// Shape of one entry in reviews.documents_reviewed (from the AI output, ARCHITECTURE.md §7).
export type DocumentReviewed = { title: string; edition?: string; pages?: string }

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow()

// ---------- plans ----------

export const plans = pgTable('plans', {
  id: uuid('id').primaryKey().defaultRandom(),
  pbtName: text('pbt_name').notNull(),
  title: text('title').notNull(),
  year: integer('year').notNull(),
  planText: text('plan_text').notNull(),
  missingDocuments: jsonb('missing_documents').$type<string[]>().notNull().default([]),
  policyReference: text('policy_reference'),
  createdAt: createdAt(),
})

// ---------- reviews ----------

export const reviews = pgTable(
  'reviews',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    planId: uuid('plan_id')
      .notNull()
      .references(() => plans.id, { onDelete: 'restrict' }),
    kind: reviewKind('kind').notNull(),
    rubricVersion: text('rubric_version').notNull(),
    // null for a manual review: no prompt and no model were used.
    promptVersion: text('prompt_version'),
    modelName: text('model_name'),
    // Calculated in code (scoring.ts) from final scores; never by the AI.
    overallScore: numeric('overall_score', { precision: 5, scale: 2, mode: 'number' }),
    rating: text('rating').$type<Rating>(),
    documentsReviewed: jsonb('documents_reviewed').$type<DocumentReviewed[]>().notNull().default([]),
    aiMissingDocuments: jsonb('ai_missing_documents').$type<string[]>().notNull().default([]),
    aiPolicyReference: text('ai_policy_reference'),
    policyReferenceLocation: text('policy_reference_location'),
    policyConfirmed: boolean('policy_confirmed').notNull().default(false),
    // The validated Gemini JSON, kept for traceability. null for a manual review.
    rawAiResponse: jsonb('raw_ai_response'),
    createdAt: createdAt(),
  },
  (t) => [index('reviews_plan_id_idx').on(t.planId)],
)

// ---------- criterion_scores ----------

export const criterionScores = pgTable(
  'criterion_scores',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    reviewId: uuid('review_id')
      .notNull()
      .references(() => reviews.id, { onDelete: 'restrict' }),
    criterionId: text('criterion_id').notNull(),
    aiScore: smallint('ai_score'), // 0–4; null = N/A
    aiQuote: text('ai_quote').notNull().default(''),
    aiLocation: text('ai_location').notNull().default(''),
    aiNote: text('ai_note').notNull().default(''),
    linkedAgency: text('linked_agency'),
    quoteCheck: quoteCheck('quote_check').notNull().default('none'),
    quoteCheckNote: text('quote_check_note').notNull().default(''),
    aiFlags: jsonb('ai_flags').$type<string[]>().notNull().default([]),
    finalScore: smallint('final_score'), // 0–4; null = not decided yet, or N/A when final_is_na
    finalIsNa: boolean('final_is_na').notNull().default(false),
    finalNote: text('final_note').notNull().default(''),
    status: scoreStatus('status').notNull().default('pending'),
  },
  (t) => [
    uniqueIndex('criterion_scores_review_criterion_uq').on(t.reviewId, t.criterionId),
    check('criterion_scores_ai_score_range', sql`${t.aiScore} IS NULL OR ${t.aiScore} BETWEEN 0 AND 4`),
    check('criterion_scores_final_score_range', sql`${t.finalScore} IS NULL OR ${t.finalScore} BETWEEN 0 AND 4`),
    check('criterion_scores_final_na_no_score', sql`NOT ${t.finalIsNa} OR ${t.finalScore} IS NULL`),
  ],
)

// ---------- actions ----------

export const actions = pgTable(
  'actions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    reviewId: uuid('review_id')
      .notNull()
      .references(() => reviews.id, { onDelete: 'restrict' }),
    criteriaAddressed: jsonb('criteria_addressed').$type<string[]>().notNull().default([]),
    description: text('description').notNull(),
    owner: text('owner').notNull(),
    deadline: date('deadline', { mode: 'string' }), // 'YYYY-MM-DD'
    resources: text('resources').notNull().default(''),
    indicator: text('indicator').notNull().default(''),
    status: actionStatus('status').notNull().default('Not started'),
    confirmed: boolean('confirmed').notNull().default(false), // false = AI draft
    sortOrder: integer('sort_order').notNull().default(0), // critical gaps first
    discarded: boolean('discarded').notNull().default(false), // never deleted
  },
  (t) => [index('actions_review_id_idx').on(t.reviewId)],
)

// ---------- audit_log ----------
// v1 has no login: the log records what changed and when, not who.
// Written only by logChange() (ticket 05), in the same transaction as the change.

export const auditLog = pgTable(
  'audit_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    entity: auditEntity('entity').notNull(),
    entityId: uuid('entity_id').notNull(),
    field: text('field').notNull(),
    oldValue: text('old_value'),
    newValue: text('new_value'),
    changedAt: timestamp('changed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('audit_log_entity_idx').on(t.entity, t.entityId)],
)

// ---------- row types ----------

export type PlanRow = typeof plans.$inferSelect
export type NewPlanRow = typeof plans.$inferInsert
export type ReviewRow = typeof reviews.$inferSelect
export type NewReviewRow = typeof reviews.$inferInsert
export type CriterionScoreRow = typeof criterionScores.$inferSelect
export type NewCriterionScoreRow = typeof criterionScores.$inferInsert
export type ActionRow = typeof actions.$inferSelect
export type NewActionRow = typeof actions.$inferInsert
export type AuditLogRow = typeof auditLog.$inferSelect
export type NewAuditLogRow = typeof auditLog.$inferInsert
