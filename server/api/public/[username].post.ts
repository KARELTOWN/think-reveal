import { eq } from 'drizzle-orm'
import { getDb, schema } from '../../db'
import { senderHash, maybePurgeSenderHashes } from '../../utils/privacy'
import { isSenderBlocked } from '../../utils/moderation'
import { checkSendLimits } from '../../utils/sendLimit'
import { scheduleNewMessagesMail } from '../../queue/mail'
import { publishToUser } from '../../utils/realtime'
import { log, errMsg } from '../../utils/logger'

const MAX_LEN = 500

export default defineEventHandler(async (event) => {
  const username = String(getRouterParam(event, 'username')).toLowerCase()
  const { body } = await readBody(event)
  const text = String(body ?? '').trim()
  if (!text) throw createError({ statusCode: 400, statusMessage: 'Écris un message.' })
  if (text.length > MAX_LEN) throw createError({ statusCode: 400, statusMessage: `${MAX_LEN} caractères maximum.` })
  const db = await getDb()
  const [u] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.username, username)).limit(1)
  if (!u) throw createError({ statusCode: 404, statusMessage: 'Utilisateur introuvable.' })
  const hash = senderHash(event)
  maybePurgeSenderHashes()
  if (await isSenderBlocked(u.id, hash)) throw createError({ statusCode: 403, statusMessage: 'Tu ne peux plus envoyer de message à ce lien.' })
  // Compteurs Redis atomiques : par expéditeur (10 / 10 min) et par destinataire (30 / 10 min, anti-inondation multi-IP).
  const limit = await checkSendLimits(hash, u.id)
  if (limit.status !== 'ok') setResponseHeader(event, 'Retry-After', limit.retryAfter)
  if (limit.status === 'sender') throw createError({ statusCode: 429, statusMessage: 'Trop de messages envoyés, réessaie plus tard.' })
  if (limit.status === 'recipient') throw createError({ statusCode: 429, statusMessage: 'Ce lien reçoit trop de messages en ce moment, réessaie plus tard.' })
  const [created] = await db.insert(schema.messages).values({ userId: u.id, body: text, senderHash: hash }).returning({ id: schema.messages.id, createdAt: schema.messages.createdAt })
  if (!created) throw createError({ statusCode: 500, statusMessage: 'Envoi impossible, réessaie.' })
  // Temps réel : prévient la boîte de réception ouverte. Un échec Redis ne doit pas faire échouer l'envoi.
  await publishToUser(u.id, { type: 'message', id: created.id, createdAt: created.createdAt.toISOString() }).catch((e) =>
    log('warn', 'publication temps réel échouée', { error: errMsg(e) }),
  )
  // Notification groupée (voir worker) : un seul mail pour plusieurs messages rapprochés. Idem : non bloquant.
  await scheduleNewMessagesMail(u.id).catch((e) => log('warn', 'planification du mail échouée', { error: errMsg(e) }))
  return { ok: true }
})
