import { revokeAllSessions } from '../../utils/session'

// Invalide toutes les sessions de l'utilisateur, appareil courant compris.
export default defineEventHandler(async (event) => {
  const { user } = await requireValidSession(event)
  await revokeAllSessions(user.id)
  await clearUserSession(event)
  return { ok: true }
})
