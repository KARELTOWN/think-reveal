import { join } from 'node:path'
import * as schema from './schema'

const migrationsFolder = join(process.cwd(), 'server/db/migrations')

type Db = Awaited<ReturnType<typeof create>>
let instance: Promise<Db> | undefined

/**
 * Postgres si DATABASE_URL est défini (Docker / production),
 * sinon PGlite (Postgres embarqué, en mémoire) pour développer ou tester sans Docker.
 */
async function create() {
  const url = process.env.DATABASE_URL
  if (url) {
    const { default: postgres } = await import('postgres')
    const { drizzle } = await import('drizzle-orm/postgres-js')
    const { migrate } = await import('drizzle-orm/postgres-js/migrator')
    const db = drizzle(postgres(url), { schema })
    await migrate(db, { migrationsFolder })
    return db as any
  }
  const { PGlite } = await import('@electric-sql/pglite')
  const { drizzle } = await import('drizzle-orm/pglite')
  const { migrate } = await import('drizzle-orm/pglite/migrator')
  const db = drizzle(new PGlite(process.env.PGLITE_DIR), { schema })
  await migrate(db, { migrationsFolder })
  return db as any
}

export function getDb(): Promise<ReturnType<typeof import('drizzle-orm/postgres-js').drizzle<typeof schema>>> {
  return (instance ??= create())
}

export { schema }
