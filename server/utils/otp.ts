import { createHmac, randomInt, timingSafeEqual } from 'node:crypto'
import { and, desc, eq, gt, isNull } from 'drizzle-orm'
import { getDb, schema } from '../db'
import { enqueueMail } from '../queue/mail'
import { renderMail } from './mailTemplate'

export const CODE_TTL_MS = 10 * 60 * 1000
export const MAX_ATTEMPTS = 5
export const RESEND_DELAY_MS = 45 * 1000

export const normalizeEmail = (email: string) => email.trim().toLowerCase()
export const isEmail = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())

/** Clé dédiée au hash des codes (32 caractères minimum), distincte de la clé de session. */
export function otpSecret() {
  const secret = process.env.OTP_HASH_SECRET
  if (!secret || secret.length < 32) throw new Error('OTP_HASH_SECRET manquant ou trop court (32 caractères minimum).')
  return secret
}

export const hash = (email: string, code: string) => createHmac('sha256', otpSecret()).update(`${email}:${code}`).digest('hex')

export function generateCode() {
  return String(randomInt(0, 1_000_000)).padStart(6, '0')
}

export async function issueCode(rawEmail: string) {
  const email = normalizeEmail(rawEmail)
  const db = await getDb()
  const [last] = await db.select().from(schema.loginCodes).where(eq(schema.loginCodes.email, email)).orderBy(desc(schema.loginCodes.createdAt)).limit(1)
  if (last && Date.now() - last.createdAt.getTime() < RESEND_DELAY_MS) {
    const wait = Math.ceil((RESEND_DELAY_MS - (Date.now() - last.createdAt.getTime())) / 1000)
    throw createError({ statusCode: 429, statusMessage: `Attends ${wait} s avant de redemander un code.` })
  }
  const code = generateCode()
  await db.insert(schema.loginCodes).values({ email, codeHash: hash(email, code), expiresAt: new Date(Date.now() + CODE_TTL_MS) })
  await enqueueMail({
    to: email,
    subject: `${code} est ton code ThinkReveal`,
    ...renderMail({
      title: 'Ton code de connexion',
      preheader: `Ton code ThinkReveal : ${code}`,
      paragraphs: ['Entre ce code dans ThinkReveal pour te connecter. Il est valable 10 minutes.'],
      code,
      footnote: "Si tu n'as rien demandé, ignore ce message : personne ne peut se connecter sans ce code.",
    }),
  })
}

/** Vérifie le code ; renvoie l'utilisateur (créé à la première connexion) et s'il est nouveau. */
export async function verifyCode(rawEmail: string, code: string) {
  const email = normalizeEmail(rawEmail)
  const db = await getDb()
  const [row] = await db
    .select()
    .from(schema.loginCodes)
    .where(and(eq(schema.loginCodes.email, email), isNull(schema.loginCodes.consumedAt), gt(schema.loginCodes.expiresAt, new Date())))
    .orderBy(desc(schema.loginCodes.createdAt))
    .limit(1)
  if (!row || row.attempts >= MAX_ATTEMPTS) throw createError({ statusCode: 400, statusMessage: 'Code invalide ou expiré.' })
  const ok = timingSafeEqual(Buffer.from(row.codeHash), Buffer.from(hash(email, code)))
  if (!ok) {
    await db.update(schema.loginCodes).set({ attempts: row.attempts + 1 }).where(eq(schema.loginCodes.id, row.id))
    throw createError({ statusCode: 400, statusMessage: 'Code invalide ou expiré.' })
  }
  await db.update(schema.loginCodes).set({ consumedAt: new Date() }).where(eq(schema.loginCodes.id, row.id))
  return findOrCreateUser(email)
}

export async function findOrCreateUser(email: string) {
  const db = await getDb()
  const [existing] = await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1)
  if (existing) return existing
  const [created] = await db.insert(schema.users).values({ email }).returning()
  return created
}
