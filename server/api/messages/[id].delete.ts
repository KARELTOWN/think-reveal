import { and, eq } from 'drizzle-orm'
import { getDb, schema } from '../../db'
import { requireUuidParam } from '../../utils/validate'

export default defineEventHandler(async (event) => {
  const { user } = await requireValidSession(event)
  const id = requireUuidParam(event)
  const db = await getDb()
  await db.delete(schema.messages).where(and(eq(schema.messages.id, id), eq(schema.messages.userId, user.id)))
  return { ok: true }
})
