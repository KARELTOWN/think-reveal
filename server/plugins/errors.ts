import { log } from '../utils/logger'

// Journalise les erreurs 5xx non gérées (les 4xx sont des erreurs normales côté client).
export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook('error', (error, ctx) => {
    const status = (error as { statusCode?: number }).statusCode ?? 500
    if (status < 500) return
    log('error', 'erreur serveur non gérée', {
      status,
      method: ctx?.event?.method,
      path: ctx?.event?.path?.split('?')[0],
      error: error.message,
    })
  })
})
