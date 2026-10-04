import { and, eq, gt, count } from 'drizzle-orm'
import { getDb, schema } from '../../db'
import { senderHash } from '../../utils/sender'
import { enqueueMail } from '../../queue/mail'
import { renderMail } from '../../utils/mailTemplate'

const MAX_LEN = 500
const WINDOW_MS = 10 * 60 * 1000
const MAX_PER_WINDOW = 5

export default defineEventHandler(async (event) => {
  const username = String(getRouterParam(event, 'username')).toLowerCase()
  const { body } = await readBody(event)
  const text = String(body ?? '').trim()
  if (!text) throw createError({ statusCode: 400, statusMessage: 'Écris un message.' })
  if (text.length > MAX_LEN) throw createError({ statusCode: 400, statusMessage: `${MAX_LEN} caractères maximum.` })
  const db = await getDb()
  const [u] = await db.select({ id: schema.users.id, email: schema.users.email }).from(schema.users).where(eq(schema.users.username, username)).limit(1)
  if (!u) throw createError({ statusCode: 404, statusMessage: 'Utilisateur introuvable.' })
  const hash = senderHash(event)
  const [{ n }] = await db
    .select({ n: count() })
    .from(schema.messages)
    .where(and(eq(schema.messages.senderHash, hash), gt(schema.messages.createdAt, new Date(Date.now() - WINDOW_MS))))
  if (n >= MAX_PER_WINDOW) throw createError({ statusCode: 429, statusMessage: 'Trop de messages envoyés, réessaie plus tard.' })
  await db.insert(schema.messages).values({ userId: u.id, body: text, senderHash: hash })
  // Notification : ne contient jamais le texte du message, seulement un lien vers la boîte de réception.
  const siteUrl = (process.env.NUXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '')
  await enqueueMail({
    to: u.email,
    subject: 'Tu as reçu un nouveau message anonyme',
    ...renderMail({
      title: 'Nouveau message anonyme',
      preheader: 'Quelqu’un vient de t’écrire sur ThinkReveal.',
      paragraphs: ['Quelqu’un vient de t’envoyer un message anonyme. Découvre ce qu’il pense, et partage-le en image si tu veux.'],
      cta: { label: 'Lire mon message', url: `${siteUrl}/messages` },
      footnote: 'Tu reçois ce mail parce que ton lien ThinkReveal a été utilisé.',
    }),
  })
  return { ok: true }
})
