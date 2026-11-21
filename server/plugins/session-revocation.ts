import { checkUserSession } from '../utils/session'

// GET /api/_auth/session (qui alimente useUserSession() côté client) appelle le hook « fetch » :
// une session révoquée est effacée et renvoyée vide, l'interface ne se croit plus connectée.
// Le pseudo renvoyé est celui de la base : un changement fait depuis un autre appareil apparaît ici.
export default defineNitroPlugin(() => {
  sessionHooks.hook('fetch', async (session: any, event) => {
    if (!session?.user) return
    const { revoked, username } = await checkUserSession(session.user)
    if (revoked) {
      await clearUserSession(event)
      delete session.user
      delete session.loggedInAt
      return
    }
    if (session.user.username !== username) session.user = { ...session.user, username }
  })
})
