import { eq } from 'drizzle-orm'
import { getDb, schema } from '../../db'
import { tooManyAttempts } from '../../utils/attempts'
import { badRequest, readJsonObject, requireString } from '../../utils/validate'
import { normalizeUsername, validateUsername } from '../../../shared/utils/username'

const MAX_ATTEMPTS = 10
const WINDOW_MS = 10 * 60 * 1000

export default defineEventHandler(async (event) => {
  const session = await requireValidSession(event)
  // Freine l'énumération des pseudos (le 409 « déjà pris » est inévitable pour choisir un pseudo).
  if (tooManyAttempts(`username:${session.user.id}`, MAX_ATTEMPTS, WINDOW_MS))
    throw createError({ statusCode: 429, statusMessage: 'Trop de tentatives, réessaie dans quelques minutes.' })
  const payload = await readJsonObject(event)
  const name = normalizeUsername(requireString(payload, 'username', 'Il faut au moins 3 caractères.'))
  const problem = validateUsername(name)
  if (problem) throw badRequest(problem)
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
  await setUserSession(event, { user: { ...session.user, username: name, sessionVersion: session.user.sessionVersion ?? 0 } })
  return { username: name }
})
