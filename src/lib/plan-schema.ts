// Rules for a plan, shared by the New and Edit plan forms (browser) and by
// createPlan and updatePlan (server), so both give the same messages. No server-only imports here.
import { z } from 'zod'

export const YEAR_MESSAGE = 'Enter a year such as 2018.'

export const newPlanSchema = z.object({
  pbtName: z.string().trim().min(1, 'Enter the PBT name.').max(200, 'Keep the PBT name under 200 characters.'),
  title: z.string().trim().min(1, 'Enter the plan title.').max(300, 'Keep the plan title under 300 characters.'),
  year: z
    .number({ error: YEAR_MESSAGE })
    .int({ error: YEAR_MESSAGE })
    .min(1980, { error: YEAR_MESSAGE })
    .max(2100, { error: YEAR_MESSAGE }),
  planText: z
    .string()
    .trim()
    .min(1, 'Paste the plan text.')
    .max(1_000_000, 'The plan text is too long (over 1 million characters).')
    .regex(/\[p\.\d+\]/, 'Add page markers like [p.1] so quotes can be traced to pages.'),
  missingDocuments: z
    .array(z.string().trim().min(1).max(300, 'Keep each document name under 300 characters.'))
    .max(50, 'List at most 50 documents.')
    // Same document twice is kept once.
    .transform((docs) => [...new Set(docs)]),
})

/** Edit plan details: any of the New plan fields, under the same rules. */
export const planChangesSchema = newPlanSchema.partial()

export type PlanChangesInput = z.input<typeof planChangesSchema>
export type NewPlanInput = z.input<typeof newPlanSchema>
export type NewPlan = z.output<typeof newPlanSchema>
export type PlanFieldErrors = Partial<Record<keyof NewPlanInput, string>>

/** First message for each field, ready to show next to that field. */
export function fieldErrors(error: z.ZodError): PlanFieldErrors {
  const out: PlanFieldErrors = {}
  for (const issue of error.issues) {
    const field = issue.path[0] as keyof NewPlanInput | undefined
    if (field && !out[field]) out[field] = issue.message
  }
  return out
}
