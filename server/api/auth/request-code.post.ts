import { isEmail, issueCode } from '../../utils/otp'

export default defineEventHandler(async (event) => {
  const { email } = await readBody(event)
  if (!isEmail(email)) throw createError({ statusCode: 400, statusMessage: 'Email invalide.' })
  await issueCode(email)
  return { ok: true }
})
