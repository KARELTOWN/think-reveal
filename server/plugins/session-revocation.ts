import { isUserSessionRevoked } from '../utils/session'

// GET /api/_auth/session (qui alimente useUserSession() côté client) appelle le hook « fetch » :
// une session révoquée est effacée et renvoyée vide, l'interface ne se croit plus connectée.
export default defineNitroPlugin(() => {
  sessionHooks.hook('fetch', async (session: any, event) => {
    if (!session?.user) return
    if (await isUserSessionRevoked(session.user)) {
      await clearUserSession(event)
      delete session.user
      delete session.loggedInAt
    }
  })
})
