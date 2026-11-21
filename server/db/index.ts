import { join } from 'node:path'
import postgres from 'postgres'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import * as schema from './schema'

const migrationsFolder = join(process.cwd(), 'server/db/migrations')

function databaseUrl() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL manquant : lance PostgreSQL avec `docker compose up -d postgres` et copie .env.example vers .env.')
  return url
}

/**
 * Applique les migrations en attente. Un verrou consultatif évite deux migrations simultanées ;
 * il est de session : il est libéré à la fermeture de la connexion (pas de unlock explicite à oublier).
 */
export async function runMigrations(url = databaseUrl()) {
  const migrator = postgres(url, { max: 1, onnotice: () => {} })
  try {
    await migrator`select pg_advisory_lock(727274)`
    await migrate(drizzle(migrator), { migrationsFolder })
  } finally {
    await migrator.end()
  }
}

let instance: Promise<ReturnType<typeof createClient>> | undefined

function createClient(url: string) {
  return drizzle(postgres(url, { onnotice: () => {} }), { schema })
}

async function create() {
  const url = databaseUrl()
  // AUTO_MIGRATE=false (production) : les migrations passent par `npm run db:migrate`, étape de déploiement dédiée.
  if (process.env.AUTO_MIGRATE !== 'false') await runMigrations(url)
  return createClient(url)
}

export function getDb() {
  // Une promesse rejetée n'est pas gardée en cache : le prochain appel réessaie.
  return (instance ??= create().catch((e) => {
    instance = undefined
    throw e
  }))
}

export { schema }
