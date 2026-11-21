import { isEmail, verifyCode } from '../../utils/otp'
import { badRequest, readJsonObject } from '../../utils/validate'

export default defineEventHandler(async (event) => {
  const { email, code } = await readJsonObject(event)
  if (!isEmail(email) || typeof code !== 'string' || !/^\d{6}$/.test(code)) throw badRequest('Code invalide ou expiré.')
  const user = await verifyCode(email, code)
  await setUserSession(event, { user: { id: user.id, email: user.email, username: user.username } })
  return { needsUsername: !user.username }
})
