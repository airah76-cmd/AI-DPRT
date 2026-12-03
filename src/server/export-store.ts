// Ticket 09: reads what the CSV files need. Writes nothing. Also used by scripts/action-check.ts.
import '@tanstack/react-start/server-only'
import { eq } from 'drizzle-orm'
import type { Db } from '../db/client.ts'
import { criterionScores, plans, reviews } from '../db/schema.ts'
import { actionsCsv, csvFilename, reviewCsv } from '../lib/csv'
import { resultView } from '../lib/result-view'
import { listActionsIn } from './action-store'

export type CsvFile = { filename: string; content: string }

export async function exportCsvIn(db: Db, reviewId: string, kind: 'review' | 'actions'): Promise<CsvFile | null> {
  const [row] = await db
    .select({
      plan: { pbtName: plans.pbtName, title: plans.title, year: plans.year },
      review: {
        id: reviews.id,
        kind: reviews.kind,
        rubricVersion: reviews.rubricVersion,
        promptVersion: reviews.promptVersion,
        modelName: reviews.modelName,
        createdAt: reviews.createdAt,
      },
    })
    .from(reviews)
    .innerJoin(plans, eq(plans.id, reviews.planId))
    .where(eq(reviews.id, reviewId))
  if (!row) return null
  const { plan, review } = row
  const filename = csvFilename(kind, plan, reviewId)
  if (kind === 'actions') {
    const register = await listActionsIn(db, reviewId)
    return register && { filename, content: actionsCsv(plan, review, register.actions) }
  }
  const scores = await db.select().from(criterionScores).where(eq(criterionScores.reviewId, reviewId))
  return { filename, content: reviewCsv(plan, review, scores, resultView(scores)) }
}
