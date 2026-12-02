// Neon + Drizzle connection. SERVER ONLY: the marker below makes the build
// fail if browser code imports this file, so DATABASE_URL never reaches it.
import '@tanstack/react-start/server-only'
import { Pool } from '@neondatabase/serverless'
import { drizzle, type NeonDatabase } from 'drizzle-orm/neon-serverless'
import * as schema from './schema.ts'

export type Db = NeonDatabase<typeof schema>

/**
 * Opens a connection pool for one request, runs `fn`, then closes the pool.
 *
 * Neon's WebSocket `Pool` driver is used (not the HTTP driver) because it can
 * run interactive transactions: `db.transaction(async (tx) => …)` is what
 * logChange() (ticket 05) needs to save a change and its audit row together.
 * Neon recommends creating, using and closing the pool inside one request in
 * serverless functions, so there is no shared module-level pool.
 * Node.js 22+ has a built-in WebSocket, so no `ws` package is needed.
 */
export async function withDb<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    // No value is printed: only the variable name.
    throw new Error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.')
  }
  const pool = new Pool({ connectionString })
  // An idle connection can drop when Neon scales to zero; don't crash the process.
  pool.on('error', (error: Error) => console.error('Postgres pool error:', error.message))
  try {
    return await fn(drizzle({ client: pool, schema }))
  } finally {
    await pool.end()
  }
}
