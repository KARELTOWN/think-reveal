import { randomUUID } from 'node:crypto'
import { isEmail, normalizeEmail, verifyCode } from '../../utils/otp'
import { clientIp } from '../../utils/privacy'
import { applyRetryAfter, enforceRateLimit } from '../../utils/rateLimit'
import { badRequest, readJsonObject } from '../../utils/validate'

export default defineEventHandler(async (event) => {
  const { email, code } = await readJsonObject(event)
  if (!isEmail(email) || typeof code !== 'string' || !/^\d{6}$/.test(code)) throw badRequest('Code invalide ou expiré.')
  const ip = clientIp(event)
  const mail = normalizeEmail(email)
  await enforceRateLimit(event, [
    { key: `verify-code:ip:${ip}`, limit: 30, windowSec: 15 * 60 },
    { key: `verify-code:email:${mail}`, limit: 15, windowSec: 15 * 60 },
    { key: 'verify-code:global', limit: 3000, windowSec: 60 * 60 },
  ])
  const user = await verifyCode(mail, code, ip).catch((e) => {
    applyRetryAfter(event, e)
    throw e
  })
  await setUserSession(event, { user: { id: user.id, email: user.email, username: user.username, sessionVersion: user.sessionVersion, sid: randomUUID() } })
  return { needsUsername: !user.username }
})
