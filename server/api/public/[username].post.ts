import { and, eq } from 'drizzle-orm'
import { getDb, schema } from '../../db'
import { senderHash, maybePurgeSenderHashes } from '../../utils/privacy'
import { isSenderBlocked } from '../../utils/moderation'
import { allowLinks, containsLink } from '../../utils/content'
import { badRequest, readJsonObject, USERNAME_RE } from '../../utils/validate'
import { checkSendLimits } from '../../utils/sendLimit'
import { scheduleNewMessagesMail } from '../../queue/mail'
import { publishToUser } from '../../utils/realtime'
import { log, errMsg } from '../../utils/logger'
import { verifyTurnstile } from '../../utils/turnstile'

const MAX_LEN = 500

export default defineEventHandler(async (event) => {
  const username = String(getRouterParam(event, 'username') ?? '').toLowerCase()
  const notFound = () => createError({ statusCode: 404, statusMessage: 'Utilisateur introuvable.' })
  if (!USERNAME_RE.test(username)) throw notFound()
  const payload = await readJsonObject(event)
  if (typeof payload.body !== 'string') throw badRequest('Écris un message.')
  const text = payload.body.trim()
  if (!text) throw badRequest('Écris un message.')
  if (text.length > MAX_LEN) throw badRequest(`${MAX_LEN} caractères maximum.`)
  if (!allowLinks() && containsLink(text)) throw badRequest('Les liens ne sont pas autorisés dans les messages.')
  await verifyTurnstile(event, payload.turnstileToken) // avant toute lecture/écriture en base
  const db = await getDb()
  // Pseudo inconnu et lien désactivé : même réponse.
  const [u] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(and(eq(schema.users.username, username), eq(schema.users.linkDisabled, false)))
    .limit(1)
  if (!u) throw notFound()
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
