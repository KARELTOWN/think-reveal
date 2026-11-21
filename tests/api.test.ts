import { describe, it, expect, beforeAll, vi } from 'vitest'
import { eq } from 'drizzle-orm'
import { randomUUID, randomBytes } from 'node:crypto'

// Tests d'intégration des routes (appelées directement) : nécessitent PostgreSQL et Redis (DATABASE_URL, REDIS_URL).
process.env.SENDER_HASH_SECRET = 'a'.repeat(40)

// Anti-robot : pas d'appel réseau à Cloudflare dans ces tests (couvert par tests/turnstile.test.ts).
vi.mock('../server/utils/turnstile', () => ({ verifyTurnstile: async () => {} }))

// Pas de vrai job de notification pour les utilisateurs de test.
vi.mock('../server/queue/mail', async (orig) => ({ ...(await orig<typeof import('../server/queue/mail')>()), scheduleNewMessagesMail: vi.fn(async () => {}) }))

interface Ctx {
  userId?: string
  params: Record<string, string>
  query: Record<string, unknown>
  body?: unknown
  ip: string
  headers: Record<string, unknown>
}
let ctx: Ctx
const stubs: Record<string, unknown> = {
  defineEventHandler: (fn: unknown) => fn,
  createError: (e: { statusCode: number; statusMessage: string }) => Object.assign(new Error(e.statusMessage), e),
  requireUserSession: async () => {
    if (!ctx.userId) throw Object.assign(new Error('Unauthorized'), { statusCode: 401 })
    return { user: { id: ctx.userId } }
  },
  getRouterParam: (_e: unknown, name: string) => ctx.params[name],
  getQuery: () => ctx.query,
  readBody: async () => ctx.body,
  readRawBody: async () => (ctx.body === undefined ? undefined : JSON.stringify(ctx.body)),
  getRequestIP: () => ctx.ip,
  getRequestHeader: () => 'test-agent',
  setResponseHeader: (_e: unknown, k: string, v: unknown) => void (ctx.headers[k] = v),
}
stubs.requireValidSession = stubs.requireUserSession // les routes utilisent requireValidSession (révocation) : même simulation
for (const [k, v] of Object.entries(stubs)) vi.stubGlobal(k, v)

const { getDb, schema } = await import('../server/db')
const { reportMessage } = await import('../server/utils/moderation')
const handler = async (path: string, c: Partial<Ctx>) => {
  ctx = { params: {}, query: {}, ip: '203.0.113.1', headers: {}, ...c }
  const mod = await import(path)
  return mod.default({})
}
const failure = async (p: Promise<unknown>) => p.then(() => undefined, (e) => e as { statusCode: number })
const randomIp = () => `198.51.100.${Math.floor(Math.random() * 250)}:${randomBytes(4).toString('hex')}`

const tag = randomBytes(4).toString('hex')
const mkUser = async (name: string) => {
  const db = await getDb()
  const [u] = await db.insert(schema.users).values({ email: `${name}-${tag}@test.com`, username: `${name}${tag}`.replace(/[^a-z0-9_]/gi, "_").toLowerCase() }).returning()
  return u
}
const mkMessage = async (userId: string, body: string, createdAt = new Date(), senderHash: string | null = null) => {
  const db = await getDb()
  const [m] = await db.insert(schema.messages).values({ userId, body, senderHash, createdAt }).returning()
  return m
}
const row = async (id: string) => (await (await getDb()).select().from(schema.messages).where(eq(schema.messages.id, id)))[0]

describe('autorisation : un utilisateur ne touche pas aux messages d’un autre', () => {
  let a: Awaited<ReturnType<typeof mkUser>>
  let b: Awaited<ReturnType<typeof mkUser>>
  let msg: Awaited<ReturnType<typeof mkMessage>>
  beforeAll(async () => {
    a = await mkUser('auth-a')
    b = await mkUser('auth-b')
    msg = await mkMessage(a.id, 'secret de A', new Date(), 'hash-x')
  })

  it('refuse les requêtes sans session', async () => {
    expect((await failure(handler('../server/api/messages/index.get', {})))?.statusCode).toBe(401)
  })
  it('lecture : 404 pour B, message pour A', async () => {
    expect((await failure(handler('../server/api/messages/[id].get', { userId: b.id, params: { id: msg.id } })))?.statusCode).toBe(404)
    expect(await handler('../server/api/messages/[id].get', { userId: a.id, params: { id: msg.id } })).toMatchObject({ id: msg.id, body: 'secret de A' })
  })
  it('lecture : un id qui n’est pas un UUID est un 400, pas une erreur serveur', async () => {
    for (const id of ['nimporte-quoi', '-'.repeat(36)])
      expect((await failure(handler('../server/api/messages/[id].get', { userId: a.id, params: { id } })))?.statusCode).toBe(400)
  })
  it('la liste de B ne contient pas le message de A', async () => {
    const page = (await handler('../server/api/messages/index.get', { userId: b.id })) as { items: unknown[] }
    expect(page.items).toEqual([])
  })
  it('marquer comme lu : sans effet pour B', async () => {
    await handler('../server/api/messages/[id].patch', { userId: b.id, params: { id: msg.id } })
    expect((await row(msg.id)).readAt).toBeNull()
    await handler('../server/api/messages/[id].patch', { userId: a.id, params: { id: msg.id } })
    expect((await row(msg.id)).readAt).not.toBeNull()
  })
  it('signalement : 404 pour B, message intact et aucun blocage', async () => {
    expect((await failure(handler('../server/api/messages/[id]/report.post', { userId: b.id, params: { id: msg.id } })))?.statusCode).toBe(404)
    expect((await row(msg.id)).reported).toBe(false)
    expect(await (await getDb()).select().from(schema.blockedSenders).where(eq(schema.blockedSenders.userId, b.id))).toEqual([])
  })
  it('suppression : sans effet pour B, effective pour A', async () => {
    await handler('../server/api/messages/[id].delete', { userId: b.id, params: { id: msg.id } })
    expect(await row(msg.id)).toBeDefined()
    await handler('../server/api/messages/[id].delete', { userId: a.id, params: { id: msg.id } })
    expect(await row(msg.id)).toBeUndefined()
  })
})

describe('envoi : limites et blocage', () => {
  const send = (username: string, ip: string, body = 'coucou') => handler('../server/api/public/[username].post', { params: { username }, body: { body }, ip })

  it('limite par expéditeur : 10 messages puis 429, même en parallèle (compteur atomique)', async () => {
    const u = await mkUser('lim-s')
    const ip = randomIp()
    const results = await Promise.all(Array.from({ length: 13 }, () => send(u.username!, ip).then(() => 'ok', (e) => e.statusCode)))
    expect(results.filter((r) => r === 'ok')).toHaveLength(10)
    expect(results.filter((r) => r === 429)).toHaveLength(3)
    const db = await getDb()
    expect(await db.select().from(schema.messages).where(eq(schema.messages.userId, u.id))).toHaveLength(10)
  })

  it('limite par destinataire : 30 messages de sources différentes puis 429', async () => {
    const u = await mkUser('lim-u')
    for (let i = 0; i < 30; i++) await send(u.username!, randomIp())
    const err = await failure(send(u.username!, randomIp()))
    expect(err?.statusCode).toBe(429)
    const db = await getDb()
    expect(await db.select().from(schema.messages).where(eq(schema.messages.userId, u.id))).toHaveLength(30)
  })

  it('un expéditeur signalé est bloqué (403) pour ce destinataire seulement', async () => {
    const u = await mkUser('blk-u')
    const other = await mkUser('blk-o')
    const ip = randomIp()
    await send(u.username!, ip)
    const [m] = await (await getDb()).select().from(schema.messages).where(eq(schema.messages.userId, u.id))
    expect(await reportMessage(u.id, m.id)).toEqual({ found: true, blocked: true })
    expect((await failure(send(u.username!, ip)))?.statusCode).toBe(403)
    await expect(send(other.username!, ip)).resolves.toEqual({ ok: true })
  })

  it('refuse un message vide ou trop long', async () => {
    const u = await mkUser('val')
    expect((await failure(send(u.username!, randomIp(), '  ')))?.statusCode).toBe(400)
    expect((await failure(send(u.username!, randomIp(), 'x'.repeat(501))))?.statusCode).toBe(400)
  })
})

describe('pagination par curseur', () => {
  it('parcourt toute la boîte sans doublon ni oubli, y compris à horodatage identique', async () => {
    const u = await mkUser('pag')
    const other = await mkUser('pag-o')
    const t0 = Date.now() - 100_000
    const same = new Date(t0 + 3000)
    const created = [
      await mkMessage(u.id, 'm1', new Date(t0 + 1000)),
      await mkMessage(u.id, 'm2', new Date(t0 + 2000)),
      await mkMessage(u.id, 'm3a', same),
      await mkMessage(u.id, 'm3b', same),
      await mkMessage(u.id, 'm3c', same),
      await mkMessage(u.id, 'm4', new Date(t0 + 4000)),
      await mkMessage(u.id, 'm5', new Date(t0 + 5000)),
    ]
    await mkMessage(other.id, 'pas à moi', new Date(t0 + 4500))
    const seen: string[] = []
    let before: string | undefined
    let pages = 0
    do {
      const p = (await handler('../server/api/messages/index.get', { userId: u.id, query: { limit: '2', ...(before ? { before } : {}) } })) as { items: { id: string; body: string }[]; nextCursor: string | null }
      expect(p.items.length).toBeLessThanOrEqual(2)
      seen.push(...p.items.map((m) => m.id))
      before = p.nextCursor ?? undefined
      pages++
    } while (before && pages < 10)
    expect(pages).toBe(4)
    expect(new Set(seen).size).toBe(7)
    expect([...seen].sort()).toEqual(created.map((m) => m.id).sort())
    // ordre : du plus récent au plus ancien
    const bodies = created.reduce<Record<string, string>>((acc, m) => ({ ...acc, [m.id]: m.body }), {})
    expect(seen.map((id) => bodies[id]).filter((b) => !b.startsWith('m3'))).toEqual(['m5', 'm4', 'm2', 'm1'])
  })

  it('borne limit (max 100) et rejette un curseur invalide', async () => {
    const u = await mkUser('pag2')
    expect((await failure(handler('../server/api/messages/index.get', { userId: u.id, query: { before: 'nimporte quoi' } })))?.statusCode).toBe(400)
    const p = (await handler('../server/api/messages/index.get', { userId: u.id, query: { limit: '100000' } })) as { items: unknown[]; unread: number }
    expect(p.items).toEqual([])
    expect(p.unread).toBe(0)
  })

  it('compte les messages non lus (toutes pages confondues)', async () => {
    const u = await mkUser('pag3')
    for (let i = 0; i < 3; i++) await mkMessage(u.id, `n${i}`, new Date(Date.now() - i * 1000))
    const p = (await handler('../server/api/messages/index.get', { userId: u.id, query: { limit: '1' } })) as { items: unknown[]; unread: number }
    expect(p.items).toHaveLength(1)
    expect(p.unread).toBe(3)
  })
})

describe('notification groupée (instantané) et purge des codes', () => {
  it('notifie une fois, avance notifiedAt, et revient en arrière si l’envoi échoue', async () => {
    const { processDigest } = await import('../server/utils/digest')
    const u = await mkUser('dig')
    await mkMessage(u.id, 'd1', new Date(Date.now() - 5000))
    await mkMessage(u.id, 'd2', new Date(Date.now() - 4000))
    const fail = await failure(processDigest(u.id, async () => { throw new Error('file indisponible') }) as Promise<unknown>)
    expect(fail).toBeInstanceOf(Error)
    const db = await getDb()
    expect((await db.select().from(schema.users).where(eq(schema.users.id, u.id)))[0].notifiedAt).toBeNull()
    const sent: number[] = []
    expect(await processDigest(u.id, async (_e, n) => void sent.push(n))).toBe(2)
    expect(await processDigest(u.id, async (_e, n) => void sent.push(n))).toBe(0)
    expect(sent).toEqual([2])
    await mkMessage(u.id, 'd3', new Date(Date.now() + 2000)) // postérieur à l'instantané : pas compté
    expect(await processDigest(u.id, async (_e, n) => void sent.push(n))).toBe(0)
  })

  it('purge les codes expirés ou consommés depuis plus de 24 h, garde les autres', async () => {
    const { purgeLoginCodes } = await import('../server/utils/maintenance')
    const db = await getDb()
    const email = `codes-${tag}@test.com`
    const day = 24 * 3600 * 1000
    const mk = async (expiresAt: Date, consumedAt: Date | null) =>
      (await db.insert(schema.loginCodes).values({ email, codeHash: randomUUID(), expiresAt, consumedAt }).returning())[0].id
    const oldExpired = await mk(new Date(Date.now() - 2 * day), null)
    const oldConsumed = await mk(new Date(Date.now() + 600_000), new Date(Date.now() - 2 * day))
    const fresh = await mk(new Date(Date.now() + 600_000), null)
    const recentExpired = await mk(new Date(Date.now() - 3600_000), null)
    await purgeLoginCodes()
    const left = (await db.select().from(schema.loginCodes).where(eq(schema.loginCodes.email, email))).map((c) => c.id)
    expect(left).not.toContain(oldExpired)
    expect(left).not.toContain(oldConsumed)
    expect(left).toContain(fresh)
    expect(left).toContain(recentExpired)
  })
})
