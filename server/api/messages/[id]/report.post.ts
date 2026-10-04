import { and, eq } from 'drizzle-orm'
import { getDb, schema } from '../../../db'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  const id = getRouterParam(event, 'id')!
  const db = await getDb()
  await db.update(schema.messages).set({ reported: true }).where(and(eq(schema.messages.id, id), eq(schema.messages.userId, user.id)))
  return { ok: true }
})
