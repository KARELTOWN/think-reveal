import { exportAccount } from '../../utils/account'

// Export RGPD : email, pseudo, messages reçus (sans empreinte d'expéditeur).
export default defineEventHandler(async (event) => {
  const { user } = await requireValidSession(event)
  const data = await exportAccount(user.id)
  if (!data) throw createError({ statusCode: 404, statusMessage: 'Compte introuvable.' })
  setResponseHeader(event, 'Content-Disposition', 'attachment; filename="thinkreveal-export.json"')
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return data
})
