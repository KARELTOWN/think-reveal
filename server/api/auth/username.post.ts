import { eq } from 'drizzle-orm'
import { getDb, schema } from '../../db'

const RESERVED = new Set(['api', 'auth', 'blog', 'messages', 'pseudo', 'verify', 'admin', 'sitemap', 'robots', 'lien', 'settings', 'confidentialite', 'conditions', 'cgu', 'mentions-legales'])

export default defineEventHandler(async (event) => {
  const session = await requireUserSession(event)
  const { username } = await readBody(event)
  const name = String(username ?? '').trim().toLowerCase()
  if (!/^[a-z0-9_]{3,20}$/.test(name) || RESERVED.has(name))
    throw createError({ statusCode: 400, statusMessage: '3 à 20 caractères : lettres, chiffres ou _.' })
  const db = await getDb()
  const [taken] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.username, name)).limit(1)
  if (taken && taken.id !== session.user.id) throw createError({ statusCode: 409, statusMessage: 'Ce pseudo est déjà pris.' })
  try {
    await db.update(schema.users).set({ username: name }).where(eq(schema.users.id, session.user.id))
  } catch (e: any) {
    // Course entre deux demandes : la contrainte unique de la base fait foi.
    if (e?.code === '23505' || e?.cause?.code === '23505') throw createError({ statusCode: 409, statusMessage: 'Ce pseudo est déjà pris.' })
    throw e
  }
  await setUserSession(event, { user: { ...session.user, username: name } })
  return { username: name }
})
