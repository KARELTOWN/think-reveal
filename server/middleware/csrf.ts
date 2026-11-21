const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

/** Vrai si l'en-tête Origin (ou à défaut Referer) pointe vers l'un des hôtes autorisés. */
export function isAllowedOrigin(origin: string | undefined, referer: string | undefined, allowedHosts: string[]) {
  const source = origin && origin !== 'null' ? origin : origin === undefined ? referer : undefined
  if (!source) return false
  try {
    return allowedHosts.includes(new URL(source).host)
  } catch {
    return false
  }
}

/**
 * Protection CSRF : toute requête modifiante vers /api/ doit venir de notre propre site.
 * Complète SameSite=Lax du cookie de session. Les routes d'authentification (login, logout) sont couvertes.
 */
export default defineEventHandler((event) => {
  if (!MUTATING.has(event.method) || !event.path.startsWith('/api/')) return
  const allowed = new Set<string>([getRequestURL(event).host])
  try {
    allowed.add(new URL(useRuntimeConfig(event).public.siteUrl).host)
  } catch {}
  if (!isAllowedOrigin(getRequestHeader(event, 'origin'), getRequestHeader(event, 'referer'), [...allowed])) {
    throw createError({ statusCode: 403, statusMessage: 'Requête refusée : origine non autorisée.' })
  }
})
