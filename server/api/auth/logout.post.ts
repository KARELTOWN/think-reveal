import { revokeSession } from '../../utils/session'

// Déconnexion de CET appareil : la session est invalidée côté serveur (son `sid` est révoqué : un cookie copié
// avant ne vaut plus rien) puis le cookie est effacé. Utilisable sans session (jamais de 401). Un cookie émis
// avant l'introduction du `sid` n'a rien à révoquer : seul son cookie est effacé.
export default defineEventHandler(async (event) => {
  const session = await getUserSession(event)
  const user = session?.user
  if (user?.sid) await revokeSession(user.sid, user.id)
  await clearUserSession(event)
  return { ok: true }
})
