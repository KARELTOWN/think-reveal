import { eq } from 'drizzle-orm'
import { getDb, schema } from '../db'

/**
 * Suppression du compte (RGPD) : les messages reçus et les blocages partent en cascade (clés
 * étrangères ON DELETE CASCADE) ; les codes de connexion de l'email sont supprimés explicitement.
 */
export async function deleteAccount(userId: string) {
  const db = await getDb()
  return db.transaction(async (tx) => {
    const [user] = await tx.select({ email: schema.users.email }).from(schema.users).where(eq(schema.users.id, userId)).limit(1)
    if (!user) return false
    await tx.delete(schema.loginCodes).where(eq(schema.loginCodes.email, user.email))
    await tx.delete(schema.users).where(eq(schema.users.id, userId))
    return true
  })
}

/** Export des données de l'utilisateur : jamais d'empreinte d'expéditeur (senderHash). */
export async function exportAccount(userId: string) {
  const db = await getDb()
  const [user] = await db
    .select({ email: schema.users.email, username: schema.users.username, createdAt: schema.users.createdAt, linkDisabled: schema.users.linkDisabled })
    .from(schema.users)
    .where(eq(schema.users.id, userId))
    .limit(1)
  if (!user) return null
  const messages = await db
    .select({ id: schema.messages.id, body: schema.messages.body, readAt: schema.messages.readAt, reported: schema.messages.reported, createdAt: schema.messages.createdAt })
    .from(schema.messages)
    .where(eq(schema.messages.userId, userId))
    .orderBy(schema.messages.createdAt)
  return { exportedAt: new Date().toISOString(), user, messages }
}
