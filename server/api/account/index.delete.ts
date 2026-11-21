import { deleteAccount } from '../../utils/account'

// Suppression du compte et de toutes ses données, puis fin de session.
export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  await deleteAccount(user.id)
  await clearUserSession(event)
  return { ok: true }
})
