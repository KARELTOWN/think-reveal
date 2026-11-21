import { isEmail, issueCode } from '../../utils/otp'
import { badRequest, readJsonObject } from '../../utils/validate'

export default defineEventHandler(async (event) => {
  const { email } = await readJsonObject(event)
  if (!isEmail(email)) throw badRequest('Email invalide.')
  await issueCode(email)
  return { ok: true }
})
