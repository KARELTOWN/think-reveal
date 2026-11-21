import { createHmac } from 'node:crypto'
import { isIPv6 } from 'node:net'
import { and, eq, isNotNull, lt } from 'drizzle-orm'
import type { H3Event } from 'h3'
import { getDb, schema } from '../db'

/** Durée de conservation de l'empreinte d'un expéditeur (sauf message signalé). */
export const SENDER_HASH_TTL_MS = 24 * 60 * 60 * 1000

export function senderSecret() {
  const secret = process.env.SENDER_HASH_SECRET
  if (!secret || secret.length < 32) throw new Error('SENDER_HASH_SECRET manquant ou trop court (32 caractères minimum).')
  return secret
}

/**
 * IPv4 inchangée. IPv6 réduite à son préfixe /64 : un abonné reçoit un /64 entier et
 * pourrait sinon changer d'adresse à volonté pour échapper à la limite et au blocage.
 */
export function normalizeIp(raw: string) {
  const ip = raw.split('%')[0] ?? raw
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)
  if (mapped?.[1]) return mapped[1]
  if (!isIPv6(ip)) return ip
  let groups: string[]
  if (ip.includes('::')) {
    const [head = '', tail = ''] = ip.split('::')
    const left = head ? head.split(':') : []
    const right = tail ? tail.split(':') : []
    groups = [...left, ...Array(8 - left.length - right.length).fill('0'), ...right]
  } else groups = ip.split(':')
  return `${groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':')}::/64`
}

/** Empreinte HMAC-SHA256(clé dédiée, IP normalisée | navigateur). Non réversible sans la clé. */
export function hashSender(ip: string, userAgent: string) {
  return createHmac('sha256', senderSecret()).update(`${normalizeIp(ip)}|${userAgent}`).digest('hex')
}

/** Adresse IP du visiteur (derrière un proxy, lue dans X-Forwarded-For comme auparavant). */
export function clientIp(event: H3Event) {
  return getRequestIP(event, { xForwardedFor: true }) ?? 'unknown'
}

export function senderHash(event: H3Event) {
  return hashSender(clientIp(event), getRequestHeader(event, 'user-agent') ?? '')
}

/** Supprime l'empreinte des messages de plus de 24 h, sauf ceux qui ont été signalés. */
export async function purgeSenderHashes(now = Date.now()) {
  const db = await getDb()
  const rows = await db
    .update(schema.messages)
    .set({ senderHash: null })
    .where(and(eq(schema.messages.reported, false), isNotNull(schema.messages.senderHash), lt(schema.messages.createdAt, new Date(now - SENDER_HASH_TTL_MS))))
    .returning({ id: schema.messages.id })
  return rows.length
}

let lastPurge = 0
/** Filet de sécurité : purge au plus une fois par heure même si le worker n'est pas lancé. */
export function maybePurgeSenderHashes() {
  if (Date.now() - lastPurge < 60 * 60 * 1000) return
  lastPurge = Date.now()
  purgeSenderHashes().catch((e) => {
    lastPurge = 0 // échec : on réessaiera à la prochaine requête
    console.warn(JSON.stringify({ level: 'warn', time: new Date().toISOString(), msg: 'purge des empreintes échouée', error: e instanceof Error ? e.message : String(e) }))
  })
}
