import { and, eq, gt, isNull, lt, lte, or, count, sql } from 'drizzle-orm'
import { getDb, schema } from '../db'
import { log, errMsg } from './logger'

/**
 * Calcule le récapitulatif des messages reçus depuis la dernière notification, de façon cohérente :
 * - un instantané `snapshot` (heure de la base) borne le comptage (`createdAt <= snapshot`) ;
 * - `notifiedAt` est avancé à cet instantané AVANT l'envoi (compare-and-set : deux jobs concurrents
 *   ne notifient pas deux fois), puis remis à sa valeur précédente si l'envoi échoue.
 * Un message arrivé après l'instantané reste > notifiedAt : il sera compté la fois suivante.
 * `send` reçoit l'email et le nombre de messages ; renvoie le nombre notifié (0 si rien à faire).
 */
export async function processDigest(userId: string, send: (email: string, n: number) => Promise<void>) {
  const db = await getDb()
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1)
  if (!user) return 0
  const [row] = (await db.execute(sql`select date_trunc('milliseconds', now()) as t`)) as unknown as Array<{ t: Date }>
  const snapshot = new Date(row!.t)
  const since = user.notifiedAt
  const [counted] = await db
    .select({ n: count() })
    .from(schema.messages)
    .where(and(eq(schema.messages.userId, user.id), lte(schema.messages.createdAt, snapshot), since ? gt(schema.messages.createdAt, since) : undefined))
  const n = counted?.n ?? 0
  if (!n) return 0
  const claimed = await db
    .update(schema.users)
    .set({ notifiedAt: snapshot })
    .where(and(eq(schema.users.id, user.id), or(isNull(schema.users.notifiedAt), lt(schema.users.notifiedAt, snapshot))))
    .returning({ id: schema.users.id })
  if (!claimed.length) return 0 // un autre job a déjà notifié
  try {
    await send(user.email, n)
  } catch (e) {
    // Retour arrière : les messages seront repris par la prochaine tentative (réessai du job ou notification suivante).
    await db.update(schema.users).set({ notifiedAt: since }).where(and(eq(schema.users.id, user.id), eq(schema.users.notifiedAt, snapshot)))
      .catch((e2) => log('error', 'digest : retour arrière de notifiedAt impossible', { error: errMsg(e2) }))
    throw e
  }
  return n
}
