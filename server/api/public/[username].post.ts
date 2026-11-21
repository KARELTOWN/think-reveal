import { and, eq, gt, count } from 'drizzle-orm'
import { getDb, schema } from '../../db'
import { senderHash, maybePurgeSenderHashes } from '../../utils/privacy'
import { isSenderBlocked } from '../../utils/moderation'
import { allowLinks, containsLink } from '../../utils/content'
import { badRequest, readJsonObject, USERNAME_RE } from '../../utils/validate'
import { scheduleNewMessagesMail } from '../../queue/mail'
import { publishToUser } from '../../utils/realtime'

const MAX_LEN = 500
const WINDOW_MS = 10 * 60 * 1000
const MAX_PER_WINDOW = 5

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
