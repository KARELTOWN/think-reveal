import { and, eq, gt, count } from 'drizzle-orm'
import { getDb, schema } from '../../db'
import { senderHash, maybePurgeSenderHashes } from '../../utils/privacy'
import { isSenderBlocked } from '../../utils/moderation'
import { scheduleNewMessagesMail } from '../../queue/mail'
import { publishToUser } from '../../utils/realtime'
import { verifyTurnstile } from '../../utils/turnstile'

const MAX_LEN = 500
const WINDOW_MS = 10 * 60 * 1000
const MAX_PER_WINDOW = 5

export default defineEventHandler(async (event) => {
  const username = String(getRouterParam(event, 'username')).toLowerCase()
  const { body, turnstileToken } = await readBody(event)
  const text = String(body ?? '').trim()
  if (!text) throw createError({ statusCode: 400, statusMessage: 'Écris un message.' })
  if (text.length > MAX_LEN) throw createError({ statusCode: 400, statusMessage: `${MAX_LEN} caractères maximum.` })
  await verifyTurnstile(event, turnstileToken) // avant toute lecture/écriture en base
  const db = await getDb()
  const [u] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.username, username)).limit(1)
  if (!u) throw createError({ statusCode: 404, statusMessage: 'Utilisateur introuvable.' })
  const hash = senderHash(event)
  maybePurgeSenderHashes()
  if (await isSenderBlocked(u.id, hash)) throw createError({ statusCode: 403, statusMessage: 'Tu ne peux plus envoyer de message à ce lien.' })
  const [{ n }] = await db
    .select({ n: count() })
    .from(schema.messages)
    .where(and(eq(schema.messages.senderHash, hash), gt(schema.messages.createdAt, new Date(Date.now() - WINDOW_MS))))
  if (n >= MAX_PER_WINDOW) throw createError({ statusCode: 429, statusMessage: 'Trop de messages envoyés, réessaie plus tard.' })
  const [created] = await db.insert(schema.messages).values({ userId: u.id, body: text, senderHash: hash }).returning({ id: schema.messages.id, createdAt: schema.messages.createdAt })
  // Temps réel : prévient la boîte de réception ouverte. Un échec Redis ne doit pas faire échouer l'envoi.
  await publishToUser(u.id, { type: 'message', id: created.id, createdAt: created.createdAt.toISOString() }).catch(() => {})
  // Notification groupée (voir worker) : un seul mail pour plusieurs messages rapprochés.
  await scheduleNewMessagesMail(u.id)
  return { ok: true }
})
