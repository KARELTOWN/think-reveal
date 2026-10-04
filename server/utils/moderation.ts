import { and, eq } from 'drizzle-orm'
import { getDb, schema } from '../db'

export async function isSenderBlocked(userId: string, hash: string) {
  const db = await getDb()
  const [row] = await db
    .select({ id: schema.blockedSenders.id })
    .from(schema.blockedSenders)
    .where(and(eq(schema.blockedSenders.userId, userId), eq(schema.blockedSenders.senderHash, hash)))
    .limit(1)
  return !!row
}

/**
 * Signale un message et bloque son expéditeur pour ce destinataire, à partir de l'empreinte conservée.
 * `blocked` est faux si l'empreinte a déjà été supprimée (message de plus de 24 h).
 */
export async function reportMessage(userId: string, messageId: string) {
  const db = await getDb()
  const [message] = await db
    .select({ id: schema.messages.id, senderHash: schema.messages.senderHash })
    .from(schema.messages)
    .where(and(eq(schema.messages.id, messageId), eq(schema.messages.userId, userId)))
    .limit(1)
  if (!message) return { found: false, blocked: false }
  await db.update(schema.messages).set({ reported: true }).where(eq(schema.messages.id, message.id))
  if (!message.senderHash) return { found: true, blocked: false }
  await db.insert(schema.blockedSenders).values({ userId, senderHash: message.senderHash }).onConflictDoNothing()
  return { found: true, blocked: true }
}
