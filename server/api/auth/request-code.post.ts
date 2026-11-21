import { isEmail, issueCode, normalizeEmail } from '../../utils/otp'
import { clientIp } from '../../utils/privacy'
import { applyRetryAfter, enforceRateLimit } from '../../utils/rateLimit'
import { badRequest, readJsonObject } from '../../utils/validate'

export default defineEventHandler(async (event) => {
  const { email } = await readJsonObject(event)
  if (!isEmail(email)) throw badRequest('Email invalide.')
  const mail = normalizeEmail(email)
  // Limites par IP, par email et globale (évite le bombardement de mails et le spam de boîtes tierces).
  await enforceRateLimit(event, [
    { key: `request-code:ip:${clientIp(event)}`, limit: 10, windowSec: 15 * 60 },
    { key: `request-code:email:${mail}`, limit: 5, windowSec: 15 * 60 },
    { key: 'request-code:global', limit: 600, windowSec: 60 * 60 },
  ])
  try {
    await issueCode(mail)
  } catch (e) {
    applyRetryAfter(event, e)
    throw e
  }
  return { ok: true }
})
