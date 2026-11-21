import { and, isNotNull, lt, or } from 'drizzle-orm'
import { getDb, schema } from '../db'

/** Âge au-delà duquel un code de connexion expiré ou consommé est supprimé. */
export const LOGIN_CODE_RETENTION_MS = 24 * 60 * 60 * 1000

/** Supprime les codes de connexion expirés ou consommés depuis plus de 24 h. Renvoie le nombre supprimé. */
export async function purgeLoginCodes(now = Date.now()) {
  const db = await getDb()
  const limit = new Date(now - LOGIN_CODE_RETENTION_MS)
  const rows = await db
    .delete(schema.loginCodes)
    .where(or(lt(schema.loginCodes.expiresAt, limit), and(isNotNull(schema.loginCodes.consumedAt), lt(schema.loginCodes.consumedAt, limit))))
    .returning({ id: schema.loginCodes.id })
  return rows.length
}

/** Supprime les sessions révoquées dont le cookie a de toute façon expiré. Renvoie le nombre supprimé. */
export async function purgeRevokedSessions(now = Date.now()) {
  const db = await getDb()
  const rows = await db
    .delete(schema.revokedSessions)
    .where(lt(schema.revokedSessions.expiresAt, new Date(now)))
    .returning({ sid: schema.revokedSessions.sid })
  return rows.length
}

/** Supprime les réservations d'anciens pseudos expirées (déjà ignorées par les routes). Renvoie le nombre supprimé. */
export async function purgeReservedUsernames(now = Date.now()) {
  const db = await getDb()
  const rows = await db
    .delete(schema.reservedUsernames)
    .where(lt(schema.reservedUsernames.reservedUntil, new Date(now)))
    .returning({ username: schema.reservedUsernames.username })
  return rows.length
}
