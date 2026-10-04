import { join } from 'node:path'
import postgres from 'postgres'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import * as schema from './schema'

const migrationsFolder = join(process.cwd(), 'server/db/migrations')

let instance: ReturnType<typeof create> | undefined

async function create() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL manquant : lance PostgreSQL avec `docker compose up -d postgres` et copie .env.example vers .env.')
  // L'app et le worker démarrent en parallèle : un verrou consultatif évite deux migrations simultanées.
  const migrator = postgres(url, { max: 1, onnotice: () => {} })
  try {
    await migrator`select pg_advisory_lock(727274)`
    await migrate(drizzle(migrator), { migrationsFolder })
    await migrator`select pg_advisory_unlock(727274)`
  } finally {
    await migrator.end()
  }
  return drizzle(postgres(url, { onnotice: () => {} }), { schema })
}

export function getDb() {
  return (instance ??= create())
}

export { schema }
