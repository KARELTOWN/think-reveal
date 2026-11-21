/**
 * Validation maison des entrées (pas de dépendance) : une entrée vide, mal formée ou aux types
 * inattendus donne une 400 claire au lieu d'une 500.
 */
export const MAX_BODY_BYTES = 4 * 1024
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const USERNAME_RE = /^[a-z0-9_]{3,20}$/

export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID_RE.test(v)

export const badRequest = (message: string) => createError({ statusCode: 400, statusMessage: message })

/** Lit le corps JSON : objet obligatoire, taille limitée (413 au-delà). */
export async function readJsonObject(event: any, maxBytes = MAX_BODY_BYTES): Promise<Record<string, unknown>> {
  const declared = Number(getRequestHeader(event, 'content-length') ?? 0)
  if (declared > maxBytes) throw createError({ statusCode: 413, statusMessage: 'Requête trop volumineuse.' })
  const raw = await readRawBody(event, 'utf8')
  if (!raw) throw badRequest('Corps de requête manquant.')
  if (Buffer.byteLength(raw) > maxBytes) throw createError({ statusCode: 413, statusMessage: 'Requête trop volumineuse.' })
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw badRequest('Corps de requête invalide (JSON attendu).')
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw badRequest('Corps de requête invalide (objet attendu).')
  return parsed as Record<string, unknown>
}

/** Champ texte obligatoire ; 400 si absent ou d'un autre type. */
export function requireString(obj: Record<string, unknown>, key: string, message: string): string {
  const v = obj[key]
  if (typeof v !== 'string') throw badRequest(message)
  return v
}

/** Paramètre d'URL UUID ; 400 si invalide. */
export function requireUuidParam(event: any, name = 'id'): string {
  const v = getRouterParam(event, name)
  if (!isUuid(v)) throw badRequest('Identifiant invalide.')
  return v
}
