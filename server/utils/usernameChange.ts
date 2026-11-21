import { and, eq, gt } from 'drizzle-orm'
import { getDb, schema } from '../db'
import { USERNAME_COOLDOWN_DAYS } from '../../shared/utils/username'

const DAY_MS = 24 * 60 * 60 * 1000
export const USERNAME_COOLDOWN_MS = USERNAME_COOLDOWN_DAYS * DAY_MS

/** Date du prochain changement possible, ou null si le changement est autorisé maintenant. */
export function nextUsernameChangeAt(username: string | null, changedAt: Date | null, now = Date.now()): Date | null {
  if (!username || !changedAt) return null // premier choix, ou jamais changé
  const next = new Date(changedAt.getTime() + USERNAME_COOLDOWN_MS)
  return next.getTime() > now ? next : null
}

/** « 21 décembre 2026 » (fuseau de Paris). */
export function formatDateFr(d: Date): string {
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' }).format(d)
}

/** Erreur métier portant le code HTTP, convertie en createError par la route. */
export class UsernameChangeError extends Error {
  constructor(public statusCode: number, message: string, public retryAfterSec?: number) {
    super(message)
  }
}

const isUnique = (e: any) => e?.code === '23505' || e?.cause?.code === '23505'
const taken = () => new UsernameChangeError(409, 'Ce pseudo est déjà pris.')

/**
 * Premier choix (libre) ou changement de pseudo, dans une transaction : l'ancien pseudo est réservé 30 jours
 * à son propriétaire, et la ligne de l'utilisateur est verrouillée pour que deux demandes simultanées du même
 * compte ne contournent pas le délai. La course entre deux comptes sur le même pseudo est tranchée par la
 * contrainte unique (409). Un pseudo identique à l'actuel ne change rien et ne consomme pas le délai.
 */
export async function changeUsername(userId: string, name: string, now = Date.now()): Promise<{ username: string; changed: boolean }> {
  const db = await getDb()
  try {
    return await db.transaction(async (tx) => {
      const [me] = await tx
        .select({ username: schema.users.username, changedAt: schema.users.usernameChangedAt })
        .from(schema.users)
        .where(eq(schema.users.id, userId))
        .for('update')
      if (!me) throw new UsernameChangeError(401, 'Session expirée, reconnecte-toi.')
      if (me.username === name) return { username: name, changed: false }

      const isChange = !!me.username
      const next = nextUsernameChangeAt(me.username, me.changedAt, now)
      if (next) {
        throw new UsernameChangeError(429, `Tu pourras changer ton pseudo à partir du ${formatDateFr(next)}.`, Math.max(1, Math.ceil((next.getTime() - now) / 1000)))
      }

      const [reservation] = await tx
        .select({ ownerId: schema.reservedUsernames.ownerId })
        .from(schema.reservedUsernames)
        .where(and(eq(schema.reservedUsernames.username, name), gt(schema.reservedUsernames.reservedUntil, new Date(now))))
        .limit(1)
      if (reservation && reservation.ownerId !== userId) throw new UsernameChangeError(409, 'Ce pseudo est réservé pour le moment, choisis-en un autre.')

      const [holder] = await tx.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.username, name)).limit(1)
      if (holder) throw taken()

      // Ligne de réservation du nouveau pseudo (à moi, ou expirée) : supprimée, il n'a plus à être protégé.
      await tx.delete(schema.reservedUsernames).where(eq(schema.reservedUsernames.username, name))
      await tx
        .update(schema.users)
        .set(isChange ? { username: name, usernameChangedAt: new Date(now) } : { username: name })
        .where(eq(schema.users.id, userId))
      if (isChange) {
        const reservedUntil = new Date(now + USERNAME_COOLDOWN_MS)
        await tx
          .insert(schema.reservedUsernames)
          .values({ username: me.username!, ownerId: userId, reservedUntil })
          .onConflictDoUpdate({ target: schema.reservedUsernames.username, set: { ownerId: userId, reservedUntil } })
      }
      return { username: name, changed: true }
    })
  } catch (e: any) {
    // Course entre deux demandes : la contrainte unique de la base fait foi.
    if (isUnique(e)) throw taken()
    throw e
  }
}
