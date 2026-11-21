import { describe, it, expect, afterAll } from 'vitest'
import { eq } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'

// Déconnexion simple : révocation de la session d'un appareil (`sid`). Nécessite PostgreSQL et Redis.
const g = globalThis as any
g.defineEventHandler = (fn: unknown) => fn
g.createError = (e: any) => Object.assign(new Error(e.statusMessage), e)
g.getUserSession = async (event: any) => event.session
g.requireUserSession = async (event: any) => {
  if (!event.session?.user) throw g.createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  return event.session
}
g.clearUserSession = async (event: any) => {
  event.cleared = true
  event.session = {}
}

const { requireValidSession } = await import('../server/utils/session')
g.requireValidSession = requireValidSession // auto-import Nitro utilisé par logout-all
const { subscribeToUser } = await import('../server/utils/realtime')
const { purgeRevokedSessions } = await import('../server/utils/maintenance')
const { getDb, schema } = await import('../server/db')
const { default: logoutHandler } = await import('../server/api/auth/logout.post')
const { default: logoutAllHandler } = await import('../server/api/auth/logout-all.post')

const tag = `logout-test-${Date.now()}`
const ids: string[] = []
const ev = (user: any) => ({ session: { user }, cleared: false }) as any
const makeUser = async (n: string) => {
  const db = await getDb()
  const [u] = await db.insert(schema.users).values({ email: `${tag}-${n}@example.test` }).returning()
  ids.push(u.id)
  return u
}
const asSession = (u: any, sid?: string) => ({ id: u.id, email: u.email, username: null, sessionVersion: 0, ...(sid ? { sid } : {}) })
const sidRows = async (sid: string) => (await getDb()).select().from(schema.revokedSessions).where(eq(schema.revokedSessions.sid, sid))
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

afterAll(async () => {
  const db = await getDb()
  for (const id of ids) await db.delete(schema.users).where(eq(schema.users.id, id))
})

describe('déconnexion simple : révocation de la session de l’appareil (sid)', () => {
  it('accepte une session avec un sid non révoqué', async () => {
    const u = await makeUser('ok')
    await expect(requireValidSession(ev(asSession(u, randomUUID())))).resolves.toBeTruthy()
  })

  it('après logout, le même cookie est refusé (401, session effacée) ; l’autre appareil reste valide', async () => {
    const u = await makeUser('two')
    const sid1 = randomUUID()
    const sid2 = randomUUID()
    const got: Array<{ type: string; sid?: string }> = []
    const stop = await subscribeToUser(u.id, (e) => got.push(e))
    const e1 = ev(asSession(u, sid1))
    expect(await logoutHandler(e1)).toEqual({ ok: true })
    expect(e1.cleared).toBe(true)
    await wait(200)
    await stop()
    expect(got).toEqual([{ type: 'revoked', sid: sid1 }]) // l'événement ne vise que la session 1
    const copy = ev(asSession(u, sid1)) // cookie copié avant la déconnexion
    await expect(requireValidSession(copy)).rejects.toMatchObject({ statusCode: 401 })
    expect(copy.cleared).toBe(true)
    const other = ev(asSession(u, sid2))
    await expect(requireValidSession(other)).resolves.toBeTruthy()
    expect(other.cleared).toBe(false)
  })

  it('expires_at vaut environ maintenant + 7 jours', async () => {
    const u = await makeUser('exp')
    const sid = randomUUID()
    await logoutHandler(ev(asSession(u, sid)))
    const [r] = await sidRows(sid)
    expect(Math.abs(r.expiresAt.getTime() - (Date.now() + 7 * 24 * 3600 * 1000))).toBeLessThan(60_000)
  })

  it('logout deux fois : idempotent', async () => {
    const u = await makeUser('twice')
    const sid = randomUUID()
    await logoutHandler(ev(asSession(u, sid)))
    await expect(logoutHandler(ev(asSession(u, sid)))).resolves.toEqual({ ok: true })
    expect(await sidRows(sid)).toHaveLength(1)
  })

  it('logout sans sid ou sans session : pas d’erreur, cookie effacé', async () => {
    const u = await makeUser('none')
    const legacy = ev(asSession(u))
    await expect(logoutHandler(legacy)).resolves.toEqual({ ok: true })
    expect(legacy.cleared).toBe(true)
    const anon = { session: {}, cleared: false } as any
    await expect(logoutHandler(anon)).resolves.toEqual({ ok: true })
    expect(anon.cleared).toBe(true)
  })

  it('une session sans sid (ancien cookie) reste valide', async () => {
    const u = await makeUser('legacy')
    await logoutHandler(ev(asSession(u, randomUUID())))
    await expect(requireValidSession(ev(asSession(u)))).resolves.toBeTruthy()
  })

  it('purge les sessions révoquées expirées et garde les autres', async () => {
    const db = await getDb()
    const old = randomUUID()
    const fresh = randomUUID()
    await db.insert(schema.revokedSessions).values([
      { sid: old, expiresAt: new Date(Date.now() - 1000) },
      { sid: fresh, expiresAt: new Date(Date.now() + 3600_000) },
    ])
    expect(await purgeRevokedSessions()).toBeGreaterThanOrEqual(1)
    expect(await sidRows(old)).toHaveLength(0)
    expect(await sidRows(fresh)).toHaveLength(1)
    await db.delete(schema.revokedSessions).where(eq(schema.revokedSessions.sid, fresh))
  })

  it('logout-all fonctionne toujours : toutes les sessions (avec sid) sont refusées', async () => {
    const u = await makeUser('all')
    expect(await logoutAllHandler(ev(asSession(u, randomUUID())))).toEqual({ ok: true })
    await expect(requireValidSession(ev(asSession(u, randomUUID())))).rejects.toMatchObject({ statusCode: 401 })
  })
})
