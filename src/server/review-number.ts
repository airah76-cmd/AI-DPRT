// Ticket 12: the number of a review on its plan ("Review #2"), as the Plan detail
// list shows it: oldest is #1.
import '@tanstack/react-start/server-only'
import { asc, eq } from 'drizzle-orm'
import type { Db } from '../db/client.ts'
import { reviews } from '../db/schema.ts'
import type { Tx } from './audit'

export async function reviewNumber(db: Db | Tx, planId: string, reviewId: string): Promise<number> {
  const rows = await db.select({ id: reviews.id }).from(reviews).where(eq(reviews.planId, planId)).orderBy(asc(reviews.createdAt), asc(reviews.id))
  return rows.findIndex((r) => r.id === reviewId) + 1
}
