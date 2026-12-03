// Ticket 09: server function for "Export review CSV" and "Export actions CSV".
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { withDb } from '../db/client.ts'
import { UUID } from '../lib/score-rules'
import { exportCsvIn, type CsvFile } from './export-store'

/** Returns null when there is no review with this id. POST so the file is never served from a cache. */
export const exportCsv = createServerFn({ method: 'POST' })
  .validator(z.object({ reviewId: z.string().regex(UUID), kind: z.enum(['review', 'actions']) }))
  .handler(({ data }): Promise<CsvFile | null> => withDb((db) => exportCsvIn(db, data.reviewId, data.kind)))
