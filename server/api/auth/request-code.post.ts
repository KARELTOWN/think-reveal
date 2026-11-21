import { isEmail, issueCode } from '../../utils/otp'
import { verifyTurnstile } from '../../utils/turnstile'

export default defineEventHandler(async (event) => {
  const { email, turnstileToken } = await readBody(event)
  if (!isEmail(email)) throw createError({ statusCode: 400, statusMessage: 'Email invalide.' })
  await verifyTurnstile(event, turnstileToken) // avant tout envoi de mail
  await issueCode(email)
  return { ok: true }
})
