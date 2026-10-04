import { eq } from 'drizzle-orm'
import { getDb, schema } from '../../db'

export default defineEventHandler(async (event) => {
  const username = String(getRouterParam(event, 'username')).toLowerCase()
  const db = await getDb()
  const [u] = await db.select({ username: schema.users.username }).from(schema.users).where(eq(schema.users.username, username)).limit(1)
  if (!u) throw createError({ statusCode: 404, statusMessage: 'Utilisateur introuvable.' })
  return u
})
