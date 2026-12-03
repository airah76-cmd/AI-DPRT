// Tickets 06 and 13: the shape of an AI review reply (ARCHITECTURE.md section 7).
// One Zod schema checks the reply; the JSON schema sent to Claude is generated
// from it, so the two cannot drift apart. No totals, ratings or gap flags: the
// code calculates those (src/scoring.ts).
import '@tanstack/react-start/server-only'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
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

const requestSchema = aiReviewSchema.extend({
  criteria: z.array(aiCriterionSchema.extend({ id: z.enum(ALL_ITEMS.map((item) => item.id)) })),
})

/**
 * The JSON schema sent to Claude as `output_config.format`. Generated from
 * aiReviewSchema, with each id limited to the rubric ids. The SDK helper drops
 * the limits Claude's schemas do not accept (such as 0 to 4, or 10 actions) into
 * descriptions; the reply is still checked against all of them by Zod.
 */
export function responseSchema(): Record<string, unknown> {
  return zodOutputFormat(requestSchema).schema
}
