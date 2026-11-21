import { describe, it, expect, afterAll, vi } from 'vitest'
import { eq } from 'drizzle-orm'
import { randomBytes } from 'node:crypto'

// Tests d'intégration du changement de pseudo limité (PostgreSQL requis, routes appelées directement).
// Auto-imports Nitro simulés : l'événement porte la session, le corps, les paramètres et les en-têtes de réponse.
const g = globalThis as any
const stubs: Record<string, unknown> = {
  defineEventHandler: (fn: unknown) => fn,
  createError: (e: any) => Object.assign(new Error(e.statusMessage), e),
  requireUserSession: async (event: any) => {
    if (!event.session?.user) throw g.createError({ statusCode: 401, statusMessage: 'Unauthorized' })
    return event.session
  },
  clearUserSession: async (event: any) => {
    event.cleared = true
    event.session = {}
  },
  setUserSession: async (event: any, data: any) => {
    event.session = { ...event.session, ...data }
  },
  readRawBody: async (event: any) => (event.body === undefined ? undefined : JSON.stringify(event.body)),
  getRequestHeader: () => undefined,
  setResponseHeader: (event: any, k: string, v: unknown) => void (event.headers[k] = v),
  getRouterParam: (event: any, name: string) => event.params?.[name],
}
for (const [k, v] of Object.entries(stubs)) vi.stubGlobal(k, v)

const { getDb, schema } = await import('../server/db')
const { requireValidSession, checkUserSession } = await import('../server/utils/session')
vi.stubGlobal('requireValidSession', requireValidSession) // les routes l'utilisent comme auto-import Nitro
const { purgeReservedUsernames } = await import('../server/utils/maintenance')
const { USERNAME_COOLDOWN_MS } = await import('../server/utils/usernameChange')
const postName = (await import('../server/api/auth/username.post')).default as (e: any) => Promise<{ username: string }>
const getState = (await import('../server/api/account/username.get')).default as (e: any) => Promise<any>
const publicPage = (await import('../server/api/public/[username].get')).default as (e: any) => Promise<{ username: string }>

const tag = randomBytes(4).toString('hex')
const ids: string[] = []
const DAY = 24 * 3600 * 1000

async function mkUser(n: string, username: string | null = null) {
  const db = await getDb()
  const [u] = await db.insert(schema.users).values({ email: `${n}-${tag}@test.com`, username }).returning()
  ids.push(u.id)
  return u
}
const device = (u: { id: string }, username: string | null) => ({ session: { user: { id: u.id, email: 'x', username, sessionVersion: 0 } }, headers: {} as Record<string, unknown>, cleared: false }) as any
const rename = (dev: any, username: string) => {
  dev.body = { username }
  return postName(dev)
}
const failure = async (p: Promise<unknown>) => p.then(() => undefined, (e) => e as { statusCode: number; message: string })
const dbUser = async (id: string) => (await (await getDb()).select().from(schema.users).where(eq(schema.users.id, id)))[0]
const backdate = async (id: string, days: number) => {
  await (await getDb()).update(schema.users).set({ usernameChangedAt: new Date(Date.now() - days * DAY) }).where(eq(schema.users.id, id))
}
const reservation = async (name: string) => (await (await getDb()).select().from(schema.reservedUsernames).where(eq(schema.reservedUsernames.username, name)))[0]
const page = (name: string) => failure(publicPage({ params: { username: name } })).then((e) => e ?? 'ok')
const name = (s: string) => `${s}_${tag}`

afterAll(async () => {
  const db = await getDb()
  for (const id of ids) await db.delete(schema.users).where(eq(schema.users.id, id))
})

describe('changement de pseudo limité', () => {
  it('le premier choix est libre : aucun délai, usernameChangedAt reste vide', async () => {
    const u = await mkUser('first')
    const dev = device(u, null)
    await expect(rename(dev, `@${name('Premier')}`)).resolves.toEqual({ username: name('premier') })
    expect(dev.session.user.username).toBe(name('premier'))
    const row = await dbUser(u.id)
    expect(row.username).toBe(name('premier'))
    expect(row.usernameChangedAt).toBeNull()
    expect(await reservation(name('premier'))).toBeUndefined()
    // Pas de délai : l'état dit qu'un changement est possible.
    expect(await getState(device(u, name('premier')))).toMatchObject({ username: name('premier'), canChange: true, nextChangeAt: null, cooldownDays: 30 })
  })

  it('refuse un second changement avant 30 jours (429, message, Retry-After) et accepte après', async () => {
    const u = await mkUser('cool', name('cool_a'))
    const dev = device(u, name('cool_a'))
    await rename(dev, name('cool_b')) // changement 1 : accepté
    expect((await dbUser(u.id)).usernameChangedAt).toBeInstanceOf(Date)
    const err = await failure(rename(dev, name('cool_c')))
    expect(err?.statusCode).toBe(429)
    expect(err?.message).toMatch(/^Tu pourras changer ton pseudo à partir du \d{1,2}(er)? \p{L}+ \d{4}\.$/u)
    const retry = Number(dev.headers['Retry-After'])
    expect(retry).toBeGreaterThan(29 * 86400)
    expect(retry).toBeLessThanOrEqual(30 * 86400)
    expect((await dbUser(u.id)).username).toBe(name('cool_b'))
    const state = await getState(device(u, name('cool_b')))
    expect(state.canChange).toBe(false)
    expect(new Date(state.nextChangeAt).getTime()).toBeGreaterThan(Date.now() + 29 * DAY)
    // 31 jours plus tard : accepté, le délai repart.
    await backdate(u.id, 31)
    await expect(rename(dev, name('cool_c'))).resolves.toEqual({ username: name('cool_c') })
    expect(Date.now() - (await dbUser(u.id)).usernameChangedAt!.getTime()).toBeLessThan(60_000)
    expect((await failure(rename(dev, name('cool_d'))))?.statusCode).toBe(429)
  })

  it('le même pseudo ne change rien et ne consomme pas le délai', async () => {
    const u = await mkUser('same', name('same_a'))
    const dev = device(u, name('same_a'))
    await expect(rename(dev, name('SAME_A'))).resolves.toEqual({ username: name('same_a') })
    let row = await dbUser(u.id)
    expect(row.usernameChangedAt).toBeNull()
    expect(await reservation(name('same_a'))).toBeUndefined()
    // Après un changement, redemander le pseudo actuel pendant le délai est un 200 sans effet (pas de 429).
    await rename(dev, name('same_b'))
    const changedAt = (await dbUser(u.id)).usernameChangedAt!.getTime()
    await expect(rename(dev, name('same_b'))).resolves.toEqual({ username: name('same_b') })
    row = await dbUser(u.id)
    expect(row.usernameChangedAt!.getTime()).toBe(changedAt)
  })

  it('réserve l’ancien pseudo 30 jours : 409 pour un autre, accepté pour l’ancien propriétaire (sous réserve du délai)', async () => {
    const owner = await mkUser('own', name('own_a'))
    const other = await mkUser('oth', name('oth_a'))
    const devOwner = device(owner, name('own_a'))
    await rename(devOwner, name('own_b'))
    const r = await reservation(name('own_a'))
    expect(r?.ownerId).toBe(owner.id)
    expect(r!.reservedUntil.getTime() - Date.now()).toBeGreaterThan(29 * DAY)
    expect(r!.reservedUntil.getTime() - Date.now()).toBeLessThanOrEqual(USERNAME_COOLDOWN_MS)

    const devOther = device(other, name('oth_a'))
    const err = await failure(rename(devOther, name('own_a')))
    expect(err).toMatchObject({ statusCode: 409, message: 'Ce pseudo est réservé pour le moment, choisis-en un autre.' })
    expect((await dbUser(other.id)).username).toBe(name('oth_a'))

    // L'ancien propriétaire doit d'abord respecter le délai...
    expect((await failure(rename(devOwner, name('own_a'))))?.statusCode).toBe(429)
    // ... puis il reprend son pseudo : la réservation correspondante disparaît, et son pseudo « b » est réservé à son tour.
    await backdate(owner.id, 31)
    await expect(rename(devOwner, name('own_a'))).resolves.toEqual({ username: name('own_a') })
    expect(await reservation(name('own_a'))).toBeUndefined()
    expect((await reservation(name('own_b')))?.ownerId).toBe(owner.id)
    expect((await dbUser(owner.id)).usernameChangedAt).toBeInstanceOf(Date)
  })

  it('une réservation expirée est ignorée', async () => {
    const owner = await mkUser('exp', name('exp_a'))
    const other = await mkUser('expo', name('expo_a'))
    await rename(device(owner, name('exp_a')), name('exp_b'))
    await (await getDb()).update(schema.reservedUsernames).set({ reservedUntil: new Date(Date.now() - 1000) }).where(eq(schema.reservedUsernames.username, name('exp_a')))
    await expect(rename(device(other, name('expo_a')), name('exp_a'))).resolves.toEqual({ username: name('exp_a') })
    expect(await reservation(name('exp_a'))).toBeUndefined()
  })

  it('l’ancien pseudo ne résout plus la page publique (404 identique à un inconnu), le nouveau oui', async () => {
    const u = await mkUser('pub', name('pub_a'))
    expect(await page(name('pub_a'))).toBe('ok')
    await rename(device(u, name('pub_a')), name('pub_b'))
    const oldErr = (await failure(publicPage({ params: { username: name('pub_a') } })))!
    const unknown = (await failure(publicPage({ params: { username: name('jamais_vu') } })))!
    expect(oldErr.statusCode).toBe(404)
    expect({ code: oldErr.statusCode, msg: oldErr.message }).toEqual({ code: unknown.statusCode, msg: unknown.message })
    expect(await publicPage({ params: { username: name('pub_b') } })).toEqual({ username: name('pub_b') })
  })

  it('purge les réservations expirées et garde les actives', async () => {
    const u = await mkUser('purge', name('purge_a'))
    const db = await getDb()
    await db.insert(schema.reservedUsernames).values([
      { username: name('purge_old'), ownerId: u.id, reservedUntil: new Date(Date.now() - 1000) },
      { username: name('purge_live'), ownerId: u.id, reservedUntil: new Date(Date.now() + DAY) },
    ])
    expect(await purgeReservedUsernames()).toBeGreaterThanOrEqual(1)
    expect(await reservation(name('purge_old'))).toBeUndefined()
    expect(await reservation(name('purge_live'))).toBeDefined()
  })

  it('supprimer le compte supprime ses réservations (cascade)', async () => {
    const u = await mkUser('casc', name('casc_a'))
    await rename(device(u, name('casc_a')), name('casc_b'))
    expect(await reservation(name('casc_a'))).toBeDefined()
    await (await getDb()).delete(schema.users).where(eq(schema.users.id, u.id))
    expect(await reservation(name('casc_a'))).toBeUndefined()
  })

  it('les autres appareils voient le nouveau pseudo (cookie périmé corrigé par le contrôle de session)', async () => {
    const u = await mkUser('multi', name('multi_a'))
    const phone = device(u, name('multi_a'))
    const laptop = device(u, name('multi_a')) // cookie qui porte encore l'ancien pseudo
    await rename(phone, name('multi_b'))
    expect(phone.session.user.username).toBe(name('multi_b'))
    expect(laptop.session.user.username).toBe(name('multi_a'))
    expect(await checkUserSession(laptop.session.user)).toEqual({ revoked: false, username: name('multi_b') })
    const s = await requireValidSession(laptop)
    expect(s.user.username).toBe(name('multi_b'))
    expect(laptop.cleared).toBe(false)
  })

  it('course : deux comptes demandent le même pseudo en même temps, jamais de 500', async () => {
    const a = await mkUser('race1')
    const b = await mkUser('race2')
    const results = await Promise.all([rename(device(a, null), name('course')), rename(device(b, null), name('course'))].map((p) => p.then(() => 200, (e) => e.statusCode)))
    expect(results.sort()).toEqual([200, 409])
  })

  it('course : deux changements simultanés du même compte, un seul passe (verrou de ligne)', async () => {
    const u = await mkUser('race3', name('race3_a'))
    const results = await Promise.all(['race3_b', 'race3_c'].map((n) => rename(device(u, name('race3_a')), name(n)).then(() => 200, (e) => e.statusCode)))
    expect(results.sort()).toEqual([200, 429])
  })

  it('les validations existantes restent (400 pour un pseudo invalide, 409 pour un pseudo pris)', async () => {
    const u = await mkUser('val', name('val_a'))
    const taken = await mkUser('valt', name('valt_a'))
    expect((await failure(rename(device(u, name('val_a')), 'a b')))?.statusCode).toBe(400)
    expect(await failure(rename(device(u, name('val_a')), taken.username!))).toMatchObject({ statusCode: 409, message: 'Ce pseudo est déjà pris.' })
    expect((await dbUser(u.id)).usernameChangedAt).toBeNull()
  })
})
