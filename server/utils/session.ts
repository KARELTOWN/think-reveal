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

export async function isUserSessionRevoked(user: { id: string; sessionVersion?: number }) {
  return isSessionRevoked(user.sessionVersion, await getDbSessionVersion(user.id))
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
