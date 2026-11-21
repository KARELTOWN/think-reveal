import { reportMessage } from '../../../utils/moderation'
import { requireUuidParam } from '../../../utils/validate'

export default defineEventHandler(async (event) => {
  const { user } = await requireValidSession(event)
  const result = await reportMessage(user.id, requireUuidParam(event))
  if (!result.found) throw createError({ statusCode: 404, statusMessage: 'Message introuvable.' })
  return { ok: true, blocked: result.blocked }
})
