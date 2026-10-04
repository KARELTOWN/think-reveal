import { reportMessage } from '../../../utils/moderation'

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event)
  const result = await reportMessage(user.id, getRouterParam(event, 'id')!)
  if (!result.found) throw createError({ statusCode: 404, statusMessage: 'Message introuvable.' })
  return { ok: true, blocked: result.blocked }
})
