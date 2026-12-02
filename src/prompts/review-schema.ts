// Ticket 06: the shape of a Gemini review reply (ARCHITECTURE.md section 7).
// One Zod schema checks the reply; the JSON schema sent to Gemini is generated
// from it, so the two cannot drift apart. No totals, ratings or gap flags: the
// code calculates those (src/scoring.ts).
import '@tanstack/react-start/server-only'
import { z } from 'zod'
import { ALL_ITEMS } from '../rubric'

export const PROMPT_VERSION = 'review-v1'

export const MAX_DRAFT_ACTIONS = 10

const documentSchema = z.object({
  title: z.string(),
  edition: z.string().nullable(),
  pages: z.number().int().min(1).nullable(),
})

export const aiCriterionSchema = z.object({
  id: z.string(),
  score: z.number().int().min(0).max(4).nullable(), // null = N/A
  quote: z.string(),
  location: z.string(),
  linked_agency: z.string().nullable(),
  note: z.string(),
})

const draftActionSchema = z.object({
  description: z.string(),
  criteria_addressed: z.array(z.string()),
  owner: z.string(),
  indicator: z.string(),
  target_date: z.string(),
})

// The id list (all 28, no extras, no duplicates) is checked in
// src/ai/parse-review.ts, so a wrong list gets a clear message naming the ids.
export const aiReviewSchema = z.object({
  documents_reviewed: z.array(documentSchema),
  missing_documents: z.array(z.string()),
  policy_reference: z.string().nullable(),
  criteria: z.array(aiCriterionSchema),
  draft_actions: z.array(draftActionSchema).max(MAX_DRAFT_ACTIONS),
})

export type AiCriterion = z.infer<typeof aiCriterionSchema>
export type AiReview = z.infer<typeof aiReviewSchema>

type JsonSchema = Record<string, unknown> & { properties?: Record<string, JsonSchema>; items?: JsonSchema }

/**
 * The JSON schema sent to Gemini as `responseJsonSchema`. Generated from
 * aiReviewSchema, plus two hints Zod does not hold: the criteria list has
 * exactly one item per rubric id, and each id is one of the rubric ids.
 * Gemini treats the schema as guidance; the reply is still checked by Zod.
 */
export function geminiResponseSchema(): JsonSchema {
  const schema = z.toJSONSchema(aiReviewSchema) as JsonSchema
  delete schema.$schema
  const criteria = schema.properties!.criteria
  criteria.minItems = ALL_ITEMS.length
  criteria.maxItems = ALL_ITEMS.length
  criteria.items!.properties!.id.enum = ALL_ITEMS.map((i) => i.id)
  return schema
}
