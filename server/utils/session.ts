import { eq, sql } from 'drizzle-orm'
import { getDb, schema } from '../db'
import { publishToUser } from './realtime'

/**
 * Révocation des sessions : chaque utilisateur a un `session_version` en base, copié dans le cookie à la
 * connexion. Incrémenter la colonne invalide tous les cookies émis avant. Pas de cache : une requête par clé
 * primaire à chaque requête authentifiée, la révocation est donc immédiate sur toutes les instances.
 */

/** Une session émise avant le déploiement n'a pas de `sessionVersion` : elle vaut 0. */
export function isSessionRevoked(sessionVersion: number | undefined | null, dbVersion: number | undefined | null) {
  if (dbVersion === undefined || dbVersion === null) return true // utilisateur supprimé
  return (sessionVersion ?? 0) !== dbVersion
}

/** Version courante en base, ou null si l'utilisateur n'existe plus. */
export async function getDbSessionVersion(userId: string): Promise<number | null> {
  const db = await getDb()
  const [row] = await db
    .select({ v: schema.users.sessionVersion })
    .from(schema.users)
    .where(eq(schema.users.id, userId))
    .limit(1)
  return row ? row.v : null
}

export async function isUserSessionRevoked(user: { id: string; sessionVersion?: number; sid?: string }) {
  const db = await getDb()
  // Une seule requête : version de l'utilisateur + EXISTS sur revoked_sessions (seulement si le cookie a un sid).
  // Les cookies sans `sid` (émis avant la déconnexion par appareil) ne sont invalidés que par leur expiration
  // naturelle ou par « Me déconnecter partout ».
  const sidRevoked = user.sid
    ? sql<boolean>`exists (select 1 from ${schema.revokedSessions} where ${schema.revokedSessions.sid} = ${user.sid})`
    : sql<boolean>`false`
  const [row] = await db
    .select({ v: schema.users.sessionVersion, sidRevoked })
    .from(schema.users)
    .where(eq(schema.users.id, user.id))
    .limit(1)
  if (!row) return true // utilisateur supprimé
  return row.sidRevoked === true || isSessionRevoked(user.sessionVersion, row.v)
}

/** Durée de vie maximale d'un cookie de session (secondes) : celle de la configuration, sinon 7 jours. */
export function sessionMaxAgeSec(): number {
  try {
    const v = (useRuntimeConfig() as any)?.session?.maxAge
    if (typeof v === 'number' && v > 0) return v
  } catch {
    // hors Nitro (tests, worker) : valeur par défaut
  }
  return 60 * 60 * 24 * 7
}

/** Révoque une seule session (appareil) ; idempotent. Ferme les flux SSE de cette session seulement. */
export async function revokeSession(sid: string, userId?: string) {
  const db = await getDb()
  const expiresAt = new Date(Date.now() + sessionMaxAgeSec() * 1000)
  await db.insert(schema.revokedSessions).values({ sid, expiresAt }).onConflictDoNothing()
  // Best effort : la révocation est déjà effective en base même si Redis est indisponible.
  if (userId) await publishToUser(userId, { type: 'revoked', sid }).catch(() => {})
}

/** Remplace `requireUserSession` : refuse (401) et efface le cookie d'une session révoquée. */
export async function requireValidSession(event: any) {
  const session = await requireUserSession(event)
  if (await isUserSessionRevoked(session.user)) {
    await clearUserSession(event)
    throw createError({ statusCode: 401, statusMessage: 'Session expirée, reconnecte-toi.' })
  }
  return session
}

/** Incrémente atomiquement la version (déconnecte tous les appareils) et ferme les flux SSE ouverts. */
export async function revokeAllSessions(userId: string): Promise<number | null> {
  const db = await getDb()
  const [row] = await db
    .update(schema.users)
    .set({ sessionVersion: sql`${schema.users.sessionVersion} + 1` })
    .where(eq(schema.users.id, userId))
    .returning({ v: schema.users.sessionVersion })
  if (!row) return null
  // Best effort : même si Redis est indisponible, la révocation est déjà effective en base.
  await publishToUser(userId, { type: 'revoked' }).catch(() => {})
  return row.v
}
