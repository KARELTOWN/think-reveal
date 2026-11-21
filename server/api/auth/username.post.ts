import { tooManyAttempts } from '../../utils/attempts'
import { badRequest, readJsonObject, requireString } from '../../utils/validate'
import { changeUsername, UsernameChangeError } from '../../utils/usernameChange'
import { normalizeUsername, validateUsername } from '../../../shared/utils/username'

const MAX_ATTEMPTS = 10
const WINDOW_MS = 10 * 60 * 1000

// Premier choix de pseudo (libre) et changements (au plus un par 30 jours, ancien pseudo réservé 30 jours).
export default defineEventHandler(async (event) => {
  const session = await requireValidSession(event)
  // Freine l'énumération des pseudos (le 409 « déjà pris » est inévitable pour choisir un pseudo).
  if (tooManyAttempts(`username:${session.user.id}`, MAX_ATTEMPTS, WINDOW_MS))
    throw createError({ statusCode: 429, statusMessage: 'Trop de tentatives, réessaie dans quelques minutes.' })
  const payload = await readJsonObject(event)
  const name = normalizeUsername(requireString(payload, 'username', 'Il faut au moins 3 caractères.'))
  const problem = validateUsername(name)
  if (problem) throw badRequest(problem)
  let result
  try {
    result = await changeUsername(session.user.id, name)
  } catch (e: any) {
    if (e instanceof UsernameChangeError) {
      if (e.retryAfterSec) setResponseHeader(event, 'Retry-After', e.retryAfterSec)
      throw createError({ statusCode: e.statusCode, statusMessage: e.message })
    }
    throw e
  }
  await setUserSession(event, { user: { ...session.user, username: result.username, sessionVersion: session.user.sessionVersion ?? 0 } })
  return { username: result.username }
})
