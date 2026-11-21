import { and, eq } from 'drizzle-orm'
import { getDb, schema } from '../../db'

// Un message du destinataire connecté (jamais celui d'un autre ; jamais senderHash).
export default defineEventHandler(async (event) => {
  const { user } = await requireValidSession(event)
  const id = getRouterParam(event, 'id')!
  // Un id qui n'est pas un UUID ferait échouer Postgres (500) : c'est simplement « introuvable ».
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw createError({ statusCode: 404, statusMessage: 'Message introuvable.' })
  const db = await getDb()
  const [m] = await db
    .select({ id: schema.messages.id, body: schema.messages.body, readAt: schema.messages.readAt, createdAt: schema.messages.createdAt })
    .from(schema.messages)
    .where(and(eq(schema.messages.id, id), eq(schema.messages.userId, user.id)))
    .limit(1)
  if (!m) throw createError({ statusCode: 404, statusMessage: 'Message introuvable.' })
  return m
})
