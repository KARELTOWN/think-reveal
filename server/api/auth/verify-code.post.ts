import { isEmail, verifyCode } from '../../utils/otp'

export default defineEventHandler(async (event) => {
  const { email, code } = await readBody(event)
  if (!isEmail(email) || typeof code !== 'string' || !/^\d{6}$/.test(code)) throw createError({ statusCode: 400, statusMessage: 'Code invalide ou expiré.' })
  const user = await verifyCode(email, code)
  await setUserSession(event, { user: { id: user.id, email: user.email, username: user.username, sessionVersion: user.sessionVersion } })
  return { needsUsername: !user.username }
})
