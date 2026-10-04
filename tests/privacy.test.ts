import { describe, it, expect, beforeAll } from 'vitest'
import { eq } from 'drizzle-orm'

process.env.SENDER_HASH_SECRET = 'a'.repeat(40)
;(globalThis as any).createError = (e: any) => Object.assign(new Error(e.statusMessage), e)


const { hashSender, normalizeIp, purgeSenderHashes, SENDER_HASH_TTL_MS } = await import('../server/utils/privacy')
const { reportMessage, isSenderBlocked } = await import('../server/utils/moderation')
const { getDb, schema } = await import('../server/db')

describe('empreinte expéditeur (HMAC)', () => {
  it('est stable, dépend de la clé dédiée et du couple IP + navigateur', () => {
    const h = hashSender('1.2.3.4', 'UA')
    expect(h).toMatch(/^[0-9a-f]{64}$/)
    expect(hashSender('1.2.3.4', 'UA')).toBe(h)
    expect(hashSender('1.2.3.5', 'UA')).not.toBe(h)
    expect(hashSender('1.2.3.4', 'autre')).not.toBe(h)
    process.env.SENDER_HASH_SECRET = 'b'.repeat(40)
    expect(hashSender('1.2.3.4', 'UA')).not.toBe(h)
    process.env.SENDER_HASH_SECRET = 'a'.repeat(40)
  })
  it('refuse de fonctionner sans clé dédiée (ou trop courte)', () => {
    const k = process.env.SENDER_HASH_SECRET
    delete process.env.SENDER_HASH_SECRET
    expect(() => hashSender('1.1.1.1', '')).toThrow(/SENDER_HASH_SECRET/)
    process.env.SENDER_HASH_SECRET = 'court'
    expect(() => hashSender('1.1.1.1', '')).toThrow(/SENDER_HASH_SECRET/)
    process.env.SENDER_HASH_SECRET = k
  })
  it('réduit une IPv6 à son /64 et gère les IPv4 mappées', () => {
    expect(normalizeIp('2001:db8:1:2:aaaa:bbbb:cccc:dddd')).toBe(normalizeIp('2001:db8:1:2::1'))
    expect(normalizeIp('2001:db8:1:3::1')).not.toBe(normalizeIp('2001:db8:1:2::1'))
    expect(normalizeIp('::ffff:9.8.7.6')).toBe('9.8.7.6')
    expect(normalizeIp('9.8.7.6')).toBe('9.8.7.6')
  })
})

describe('purge 24 h et blocage au signalement', () => {
  let userId = ''
  const mk = async (body: string, hash: string, ageMs: number, reported = false) => {
    const db = await getDb()
    const [m] = await db.insert(schema.messages).values({ userId, body, senderHash: hash, reported, createdAt: new Date(Date.now() - ageMs) }).returning()
    return m
  }
  const hashOf = async (id: string) => (await (await getDb()).select().from(schema.messages).where(eq(schema.messages.id, id)))[0].senderHash

  beforeAll(async () => {
    const db = await getDb()
    ;[{ id: userId }] = await db.insert(schema.users).values({ email: `p${Date.now()}@test.com`, username: `p${Date.now()}` }).returning()
  })

  it('supprime l’empreinte après 24 h, sauf pour les messages signalés', async () => {
    const old = await mk('vieux', 'h-old', SENDER_HASH_TTL_MS + 60_000)
    const oldReported = await mk('vieux signalé', 'h-rep', SENDER_HASH_TTL_MS + 60_000, true)
    const recent = await mk('récent', 'h-new', 60_000)
    await purgeSenderHashes()
    expect(await hashOf(old.id)).toBeNull()
    expect(await hashOf(oldReported.id)).toBe('h-rep')
    expect(await hashOf(recent.id)).toBe('h-new')
  })

  it('signaler un message bloque son expéditeur pour ce destinataire seulement', async () => {
    const m = await mk('méchant', 'h-bad', 1000)
    expect(await isSenderBlocked(userId, 'h-bad')).toBe(false)
    expect(await reportMessage(userId, m.id)).toEqual({ found: true, blocked: true })
    expect(await isSenderBlocked(userId, 'h-bad')).toBe(true)
    expect(await isSenderBlocked(userId, 'h-other')).toBe(false)
    expect(await isSenderBlocked('00000000-0000-0000-0000-000000000000', 'h-bad')).toBe(false)
    // idempotent
    expect(await reportMessage(userId, m.id)).toEqual({ found: true, blocked: true })
  })

  it('signaler un message déjà purgé ne peut plus bloquer (empreinte supprimée)', async () => {
    const m = await mk('trop vieux', 'h-gone', SENDER_HASH_TTL_MS + 60_000)
    await purgeSenderHashes()
    expect(await reportMessage(userId, m.id)).toEqual({ found: true, blocked: false })
  })

  it('ne signale pas le message d’un autre utilisateur', async () => {
    const m = await mk('à moi', 'h-x', 1000)
    expect(await reportMessage('00000000-0000-0000-0000-000000000000', m.id)).toEqual({ found: false, blocked: false })
  })
})
