import { and, eq } from 'drizzle-orm'
import { getDb, schema } from '../../db'

// Marque le message comme lu.
export default defineEventHandler(async (event) => {
  const { user } = await requireValidSession(event)
  const id = getRouterParam(event, 'id')!
  const db = await getDb()
  await db.update(schema.messages).set({ readAt: new Date() }).where(and(eq(schema.messages.id, id), eq(schema.messages.userId, user.id)))
  return { ok: true }
})
