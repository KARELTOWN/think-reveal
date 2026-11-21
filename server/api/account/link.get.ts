import { eq } from 'drizzle-orm'
import { getDb, schema } from '../../db'

// État du lien public (désactivé ou non) pour le propriétaire.
export default defineEventHandler(async (event) => {
  const { user } = await requireValidSession(event)
  const db = await getDb()
  const [row] = await db.select({ disabled: schema.users.linkDisabled }).from(schema.users).where(eq(schema.users.id, user.id)).limit(1)
  return { disabled: row?.disabled ?? false }
})
