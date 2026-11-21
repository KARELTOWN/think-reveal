// Applique les migrations Drizzle (étape de déploiement dédiée). Usage : npm run db:migrate
import { runMigrations } from '../server/db'

try {
  await runMigrations()
  console.log('[migrate] migrations appliquées')
} catch (e) {
  console.error(`[migrate] échec : ${e instanceof Error ? e.message : e}`)
  process.exit(1)
}
