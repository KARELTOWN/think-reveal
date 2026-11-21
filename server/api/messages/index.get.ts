import { desc, eq } from 'drizzle-orm'
import { getDb, schema } from '../../db'

// Ne renvoie jamais senderHash : l'anonymat est total.
export default defineEventHandler(async (event) => {
  const { user } = await requireValidSession(event)
  const db = await getDb()
  return db
    .select({ id: schema.messages.id, body: schema.messages.body, readAt: schema.messages.readAt, createdAt: schema.messages.createdAt })
    .from(schema.messages)
    .where(eq(schema.messages.userId, user.id))
    .orderBy(desc(schema.messages.createdAt))
})
