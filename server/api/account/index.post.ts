import { deleteAccount } from '../../utils/account'

// Même effet que DELETE /api/account (pour les clients qui ne savent pas envoyer de DELETE).
export default defineEventHandler(async (event) => {
  const { user } = await requireValidSession(event)
  await deleteAccount(user.id)
  await clearUserSession(event)
  return { ok: true }
})
