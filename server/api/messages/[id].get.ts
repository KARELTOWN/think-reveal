import { and, eq } from 'drizzle-orm'
import { getDb, schema } from '../../db'
import { requireUuidParam } from '../../utils/validate'

// Un message du destinataire connecté (jamais celui d'un autre ; jamais senderHash).
export default defineEventHandler(async (event) => {
  const { user } = await requireValidSession(event)
  const id = requireUuidParam(event) // 400 si l'id n'est pas un UUID (évite l'erreur Postgres)
  const db = await getDb()
  const [m] = await db
    .select({ id: schema.messages.id, body: schema.messages.body, readAt: schema.messages.readAt, createdAt: schema.messages.createdAt })
    .from(schema.messages)
    .where(and(eq(schema.messages.id, id), eq(schema.messages.userId, user.id)))
    .limit(1)
  if (!m) throw createError({ statusCode: 404, statusMessage: 'Message introuvable.' })
  return m
})
