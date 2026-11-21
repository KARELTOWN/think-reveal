import type { H3Event } from 'h3'

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
const TIMEOUT_MS = 5000
const MAX_TOKEN_LEN = 2048
const ERR_ROBOT = 'Vérification anti-robot échouée, réessaie.'

/**
 * Vérifie un jeton Cloudflare Turnstile. À appeler AVANT toute écriture en base ou envoi de mail.
 * - jeton absent / refusé / expiré / déjà utilisé : 400
 * - Cloudflare injoignable (réseau, délai, réponse illisible) : 503 (journalisé)
 * - secret absent : refus en production (échec fermé), contournement journalisé en développement uniquement.
 * Vie privée : l'IP du visiteur n'est volontairement PAS transmise à Cloudflare (pas de champ remoteip).
 * Un jeton ne sert qu'une fois : ne pas le réutiliser pour une 2e requête.
 */
export async function verifyTurnstile(_event: H3Event, token: unknown): Promise<void> {
  const secret = process.env.TURNSTILE_SECRET_KEY
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      console.error('[turnstile] TURNSTILE_SECRET_KEY manquant en production : requête refusée.')
      throw createError({ statusCode: 503, statusMessage: 'Vérification anti-robot indisponible, réessaie plus tard.' })
    }
    console.warn('[turnstile] TURNSTILE_SECRET_KEY absent (hors production) : vérification anti-robot ignorée.')
    return
  }

  if (typeof token !== 'string' || !token.trim() || token.length > MAX_TOKEN_LEN) {
    throw createError({ statusCode: 400, statusMessage: ERR_ROBOT })
  }

  let data: { success?: boolean, 'error-codes'?: string[] }
  try {
    const res = await fetch(SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    data = await res.json()
  } catch (e: any) {
    console.error('[turnstile] Cloudflare injoignable :', e?.name === 'TimeoutError' ? 'délai dépassé' : e?.message || e)
    throw createError({ statusCode: 503, statusMessage: 'Le service anti-robot est injoignable, réessaie dans un instant.' })
  }

  if (!data?.success) {
    const codes = data?.['error-codes'] ?? []
    // Secret invalide côté serveur : erreur de configuration, à signaler dans les journaux.
    if (codes.some((c) => c === 'invalid-input-secret' || c === 'missing-input-secret')) {
      console.error('[turnstile] Secret refusé par Cloudflare (', codes.join(','), ') : vérifier TURNSTILE_SECRET_KEY.')
    }
    throw createError({ statusCode: 400, statusMessage: ERR_ROBOT })
  }
}
