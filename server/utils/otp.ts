import { createHmac, randomInt, timingSafeEqual } from 'node:crypto'
import { and, desc, eq, gt, isNull } from 'drizzle-orm'
import { getDb, schema } from '../db'
import { enqueueMail } from '../queue/mail'
import { renderMail } from './mailTemplate'
import { clearFailures, getLock, recordFailure, tooManyRequests } from './rateLimit'

export const CODE_TTL_MS = 10 * 60 * 1000
export const MAX_ATTEMPTS = 5
export const RESEND_DELAY_MS = 45 * 1000
/** Échecs de vérification tolérés sur 15 min (tous codes confondus) avant verrouillage temporaire. */
export const FAIL_WINDOW_SEC = 15 * 60
export const MAX_FAILS_PER_EMAIL = 10
export const MAX_FAILS_PER_IP = 20
const failKeys = (email: string, ip?: string) => [
  { key: `otp-fail:email:${email}`, limit: MAX_FAILS_PER_EMAIL },
  ...(ip ? [{ key: `otp-fail:ip:${ip}`, limit: MAX_FAILS_PER_IP }] : []),
]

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
  // Un seul code actif : les codes précédents non consommés sont invalidés.
  await db.update(schema.loginCodes).set({ consumedAt: new Date() }).where(and(eq(schema.loginCodes.email, email), isNull(schema.loginCodes.consumedAt)))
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
export async function verifyCode(rawEmail: string, code: string, ip?: string) {
  const email = normalizeEmail(rawEmail)
  // Verrouillage par email et par IP, valable à travers les demandes de nouveaux codes.
  for (const f of failKeys(email, ip)) {
    const wait = await getLock(f.key, f.limit)
    if (wait) throw tooManyRequests(wait, `Trop d'essais. Réessaie dans ${Math.max(1, Math.ceil(wait / 60))} min.`)
  }
  const fail = async () => {
    for (const f of failKeys(email, ip)) await recordFailure(f.key, FAIL_WINDOW_SEC)
    throw createError({ statusCode: 400, statusMessage: 'Code invalide ou expiré.' })
  }
  const db = await getDb()
  const [row] = await db
    .select()
    .from(schema.loginCodes)
    .where(and(eq(schema.loginCodes.email, email), isNull(schema.loginCodes.consumedAt), gt(schema.loginCodes.expiresAt, new Date())))
    .orderBy(desc(schema.loginCodes.createdAt))
    .limit(1)
  if (!row || row.attempts >= MAX_ATTEMPTS) return fail()
  const ok = timingSafeEqual(Buffer.from(row.codeHash), Buffer.from(hash(email, code)))
  if (!ok) {
    await db.update(schema.loginCodes).set({ attempts: row.attempts + 1 }).where(eq(schema.loginCodes.id, row.id))
    return fail()
  }
  await db.update(schema.loginCodes).set({ consumedAt: new Date() }).where(eq(schema.loginCodes.id, row.id))
  await clearFailures(`otp-fail:email:${email}`)
  return findOrCreateUser(email)
}

export async function findOrCreateUser(email: string) {
  const db = await getDb()
  const [existing] = await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1)
  if (existing) return existing
  // Deux premières connexions simultanées : la contrainte unique départage, le perdant relit le compte créé.
  const [created] = await db.insert(schema.users).values({ email }).onConflictDoNothing({ target: schema.users.email }).returning()
  if (created) return created
  const [again] = await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1)
  if (!again) throw createError({ statusCode: 500, statusMessage: 'Création du compte impossible.' })
  return again
}
