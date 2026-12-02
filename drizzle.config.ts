// drizzle-kit settings. `npm run db:generate` writes SQL into drizzle/ (no DB
// connection); `npm run db:migrate` applies it to the branch in .env.
// drizzle-kit reads .env on its own.
import { defineConfig } from 'drizzle-kit'

// Migrations use the direct (unpooled) connection: Neon's pooler runs in
// transaction mode, which is not suitable for schema changes.
const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: { url: url ?? '' },
  strict: true,
  verbose: true,
})
