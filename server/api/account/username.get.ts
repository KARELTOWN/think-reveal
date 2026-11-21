import { eq } from 'drizzle-orm'
import { getDb, schema } from '../../db'
import { nextUsernameChangeAt } from '../../utils/usernameChange'
import { USERNAME_COOLDOWN_DAYS } from '../../../shared/utils/username'

// Pseudo actuel et état du délai de changement (un changement par 30 jours).
export default defineEventHandler(async (event) => {
  const { user } = await requireValidSession(event)
  const db = await getDb()
  const [row] = await db
    .select({ username: schema.users.username, changedAt: schema.users.usernameChangedAt })
    .from(schema.users)
    .where(eq(schema.users.id, user.id))
    .limit(1)
  const next = nextUsernameChangeAt(row?.username ?? null, row?.changedAt ?? null)
  return { username: row?.username ?? null, canChange: !next, nextChangeAt: next ? next.toISOString() : null, cooldownDays: USERNAME_COOLDOWN_DAYS }
})
