import { describe, it, expect, afterAll } from 'vitest'
import { eq } from 'drizzle-orm'

// Auto-imports Nitro simulés : l'événement porte directement la session et mémorise l'effacement.
const g = globalThis as any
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

const { isSessionRevoked, requireValidSession, revokeAllSessions, getDbSessionVersion } = await import('../server/utils/session')
const { subscribeToUser } = await import('../server/utils/realtime')
const { getDb, schema } = await import('../server/db')

const tag = `session-test-${Date.now()}`
const ev = (user: any) => ({ session: { user }, cleared: false }) as any
const ids: string[] = []

async function makeUser(n: string) {
  const db = await getDb()
  const [u] = await db.insert(schema.users).values({ email: `${tag}-${n}@example.test` }).returning()
  ids.push(u.id)
  return u
}
const asUser = (u: any, sessionVersion?: number) => ({ id: u.id, email: u.email, username: null, ...(sessionVersion === undefined ? {} : { sessionVersion }) })

afterAll(async () => {
  const db = await getDb()
  for (const id of ids) await db.delete(schema.users).where(eq(schema.users.id, id))
})

describe('isSessionRevoked (pure)', () => {
  it('compare les versions, une session sans version vaut 0', () => {
    expect(isSessionRevoked(0, 0)).toBe(false)
    expect(isSessionRevoked(undefined, 0)).toBe(false)
    expect(isSessionRevoked(undefined, 1)).toBe(true)
    expect(isSessionRevoked(1, 2)).toBe(true)
    expect(isSessionRevoked(0, null)).toBe(true)
  })
})

describe('requireValidSession (Postgres)', () => {
  it('accepte une session valide', async () => {
    const u = await makeUser('ok')
    const e = ev(asUser(u, 0))
    await expect(requireValidSession(e)).resolves.toBeTruthy()
    expect(e.cleared).toBe(false)
  })

  it('accepte une session sans sessionVersion tant que la colonne vaut 0', async () => {
    const u = await makeUser('legacy')
    const e = ev(asUser(u))
    await expect(requireValidSession(e)).resolves.toBeTruthy()
    await revokeAllSessions(u.id)
    const e2 = ev(asUser(u))
    await expect(requireValidSession(e2)).rejects.toMatchObject({ statusCode: 401, statusMessage: 'Session expirée, reconnecte-toi.' })
  })

  it('refuse (401) et efface la session portant l’ancienne version après révocation', async () => {
    const u = await makeUser('revoked')
    expect(await revokeAllSessions(u.id)).toBe(1)
    const e = ev(asUser(u, 0))
    await expect(requireValidSession(e)).rejects.toMatchObject({ statusCode: 401 })
    expect(e.cleared).toBe(true)
    // Une nouvelle connexion (version courante) est acceptée.
    await expect(requireValidSession(ev(asUser(u, 1)))).resolves.toBeTruthy()
  })

  it('l’incrément est atomique : deux appels simultanés donnent +2', async () => {
    const u = await makeUser('atomic')
    await Promise.all([revokeAllSessions(u.id), revokeAllSessions(u.id)])
    expect(await getDbSessionVersion(u.id)).toBe(2)
  })

  it('refuse un utilisateur supprimé', async () => {
    const u = await makeUser('deleted')
    const db = await getDb()
    await db.delete(schema.users).where(eq(schema.users.id, u.id))
    const e = ev(asUser(u, 0))
    await expect(requireValidSession(e)).rejects.toMatchObject({ statusCode: 401 })
    expect(e.cleared).toBe(true)
  })

  it('la révocation d’un utilisateur n’affecte pas un autre', async () => {
    const a = await makeUser('a')
    const b = await makeUser('b')
    await revokeAllSessions(a.id)
    await expect(requireValidSession(ev(asUser(b, 0)))).resolves.toBeTruthy()
    expect(await getDbSessionVersion(b.id)).toBe(0)
  })

  it('publie un événement « revoked » sur le canal de l’utilisateur', async () => {
    const u = await makeUser('sse')
    const got: string[] = []
    const stop = await subscribeToUser(u.id, (e) => got.push(e.type))
    await revokeAllSessions(u.id)
    await new Promise((r) => setTimeout(r, 200))
    await stop()
    expect(got).toEqual(['revoked'])
  })
})
