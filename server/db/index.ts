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
  const db = drizzle(postgres(url), { schema })
  await migrate(db, { migrationsFolder })
  return db
}

export function getDb() {
  return (instance ??= create())
}

export { schema }
