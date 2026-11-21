import { and, eq } from 'drizzle-orm'
import { getDb, schema } from '../../db'
import { requireUuidParam } from '../../utils/validate'

// Marque le message comme lu.
export default defineEventHandler(async (event) => {
  const { user } = await requireValidSession(event)
  const id = requireUuidParam(event)
  const db = await getDb()
  await db.update(schema.messages).set({ readAt: new Date() }).where(and(eq(schema.messages.id, id), eq(schema.messages.userId, user.id)))
  return { ok: true }
})
