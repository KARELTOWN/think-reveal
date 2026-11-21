import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.stubGlobal('createError', (e: any) => Object.assign(new Error(e.statusMessage), e))
vi.stubGlobal('defineEventHandler', (h: any) => h)
const sent: any[] = []
vi.mock('../server/queue/mail', () => ({ enqueueMail: async (j: any) => void sent.push(j) }))
process.env.NUXT_SESSION_PASSWORD = 'x'.repeat(32)

const { eq } = await import('drizzle-orm')
const { getDb, schema } = await import('../server/db')
const rl = await import('../server/utils/rateLimit')
const { issueCode, verifyCode, MAX_FAILS_PER_EMAIL, MAX_FAILS_PER_IP } = await import('../server/utils/otp')
const { pickForwardedIp, trustedProxyHops } = await import('../server/utils/privacy')
const { isAllowedOrigin } = await import('../server/middleware/csrf')
const { buildCsp } = await import('../server/middleware/securityHeaders')

const run = Date.now().toString(36)
let now = 1_000_000
beforeEach(() => {
  now = 1_000_000
  rl.setRateStore(rl.createMemoryStore(() => now))
  sent.length = 0
})
const code = () => /\b(\d{6})\b/.exec(sent.at(-1).text)![1]

describe('limitation de débit', () => {
  const rule = { key: 'k', limit: 3, windowSec: 60 }
  it('autorise jusqu’à la limite puis refuse avec un délai', async () => {
    for (let i = 0; i < 3; i++) expect((await rl.checkRateLimit([rule])).allowed).toBe(true)
    const r = await rl.checkRateLimit([rule])
    expect(r.allowed).toBe(false)
    expect(r.retryAfter).toBe(60)
  })
  it('repart de zéro après la fenêtre', async () => {
    for (let i = 0; i < 4; i++) await rl.checkRateLimit([rule])
    now += 61_000
    expect((await rl.checkRateLimit([rule])).allowed).toBe(true)
  })
  it('refuse si une seule des règles est dépassée', async () => {
    const r = await rl.checkRateLimit([{ key: 'a', limit: 1, windowSec: 10 }, { key: 'b', limit: 100, windowSec: 10 }])
    expect(r.allowed).toBe(true)
    expect((await rl.checkRateLimit([{ key: 'a', limit: 1, windowSec: 10 }, { key: 'b', limit: 100, windowSec: 10 }])).allowed).toBe(false)
  })
  it('enforceRateLimit lève une 429 avec Retry-After', async () => {
    const headers: Record<string, string> = {}
    vi.stubGlobal('setResponseHeader', (_e: any, k: string, v: string) => void (headers[k] = v))
    await rl.enforceRateLimit({} as any, [{ key: 'z', limit: 0, windowSec: 120 }]).then(
      () => expect.unreachable(),
      (e) => {
        expect(e.statusCode).toBe(429)
        expect(e.statusMessage).toMatch(/Réessaie/)
      },
    )
    expect(Number(headers['Retry-After'])).toBe(120)
  })
  it('laisse passer si Redis est indisponible', async () => {
    rl.setRateStore({ hit: async () => { throw new Error('down') }, peek: async () => { throw new Error('down') }, reset: async () => {} })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect((await rl.checkRateLimit([{ key: 'x', limit: 0, windowSec: 1 }])).allowed).toBe(true)
  })
  it('le script Redis fait INCR+EXPIRE en un seul appel eval', async () => {
    const calls: any[] = []
    const store = rl.createRedisStore({ eval: async (...a: any[]) => (calls.push(a), [2, 55]), get: async () => null, ttl: async () => -2, del: async () => 1 } as any)
    expect(await store.hit('k', 60)).toEqual({ count: 2, ttl: 55 })
    expect(calls).toHaveLength(1)
    expect(calls[0][0]).toMatch(/INCR[\s\S]*EXPIRE/)
    expect(calls[0].slice(1)).toEqual([1, 'rl:k', 60])
  })
})

describe('verrouillage OTP', () => {
  const bad = (good: string) => (good === '000000' ? '111111' : '000000')
  it('verrouille l’email après trop d’échecs, même avec un nouveau code', async () => {
    const email = `lock${run}@test.com`
    for (let i = 0; i < MAX_FAILS_PER_EMAIL; i++) {
      now += 50_000 // respecte le délai de renvoi
      await issueCode(email).catch(() => {})
      await expect(verifyCode(email, bad(code()))).rejects.toMatchObject({ statusCode: 400 })
    }
    await expect(verifyCode(email, code())).rejects.toMatchObject({ statusCode: 429, data: { retryAfter: expect.any(Number) } })
  })
  it('verrouille l’IP à travers plusieurs emails', async () => {
    for (let i = 0; i < MAX_FAILS_PER_IP; i++) await expect(verifyCode(`u${i}${run}@test.com`, '123456', '9.9.9.9')).rejects.toMatchObject({ statusCode: 400 })
    await expect(verifyCode(`autre${run}@test.com`, '123456', '9.9.9.9')).rejects.toMatchObject({ statusCode: 429 })
    await expect(verifyCode(`autre${run}@test.com`, '123456', '8.8.8.8')).rejects.toMatchObject({ statusCode: 400 })
  })
  it('le verrou expire avec la fenêtre', async () => {
    for (let i = 0; i < MAX_FAILS_PER_EMAIL; i++) await expect(verifyCode(`exp${run}@test.com`, '123456')).rejects.toMatchObject({ statusCode: 400 })
    await expect(verifyCode(`exp${run}@test.com`, '123456')).rejects.toMatchObject({ statusCode: 429 })
    now += 16 * 60_000
    await expect(verifyCode(`exp${run}@test.com`, '123456')).rejects.toMatchObject({ statusCode: 400 })
  })
  it('un seul code actif : l’ancien code est invalidé par le nouveau', async () => {
    await issueCode(`one${run}@test.com`)
    const first = code()
    // l'horloge de la base est réelle : on vieillit le premier code pour passer le délai de renvoi
    const db = await getDb()
    await db.update(schema.loginCodes).set({ createdAt: new Date(Date.now() - 60_000) }).where(eq(schema.loginCodes.email, `one${run}@test.com`))
    await issueCode(`one${run}@test.com`)
    const second = code()
    const rows = await db.select().from(schema.loginCodes).where(eq(schema.loginCodes.email, `one${run}@test.com`))
    expect(rows.filter((r) => !r.consumedAt)).toHaveLength(1)
    if (first !== second) await expect(verifyCode(`one${run}@test.com`, first)).rejects.toThrow()
    await expect(verifyCode(`one${run}@test.com`, second)).resolves.toMatchObject({ email: `one${run}@test.com` })
  })
  it('une connexion réussie remet le compteur de l’email à zéro', async () => {
    await issueCode(`ok${run}@test.com`)
    const good = code()
    // 4 échecs (< 5 essais par code) puis succès : le compteur de l'email repart de zéro
    for (let i = 0; i < 4; i++) await expect(verifyCode(`ok${run}@test.com`, bad(good))).rejects.toThrow()
    await expect(verifyCode(`ok${run}@test.com`, good)).resolves.toMatchObject({ email: `ok${run}@test.com` })
    expect((await rl.getLock(`otp-fail:email:ok${run}@test.com`, 1))).toBe(0)
  })
})

describe('clientIp', () => {
  it('ignore X-Forwarded-For sans TRUST_PROXY', () => {
    expect(trustedProxyHops(undefined)).toBe(0)
    expect(trustedProxyHops('')).toBe(0)
    expect(pickForwardedIp('6.6.6.6', 0)).toBeUndefined()
  })
  it('lit l’entrée ajoutée par le proxy de confiance (depuis la droite)', () => {
    expect(trustedProxyHops('true')).toBe(1)
    expect(trustedProxyHops('2')).toBe(2)
    expect(pickForwardedIp('6.6.6.6, 1.2.3.4', 1)).toBe('1.2.3.4')
    expect(pickForwardedIp('6.6.6.6, 1.2.3.4, 10.0.0.1', 2)).toBe('1.2.3.4')
    expect(pickForwardedIp('pas-une-ip', 1)).toBeUndefined()
  })
})

describe('CSRF', () => {
  const hosts = ['thr.app', 'localhost:3000']
  it('accepte notre origine, refuse les autres et l’absence d’en-têtes', () => {
    expect(isAllowedOrigin('https://thr.app', undefined, hosts)).toBe(true)
    expect(isAllowedOrigin(undefined, 'http://localhost:3000/messages', hosts)).toBe(true)
    expect(isAllowedOrigin('https://evil.com', 'https://thr.app/', hosts)).toBe(false)
    expect(isAllowedOrigin('null', undefined, hosts)).toBe(false)
    expect(isAllowedOrigin(undefined, undefined, hosts)).toBe(false)
    expect(isAllowedOrigin('https://thr.app.evil.com', undefined, hosts)).toBe(false)
  })
})

describe('CSP', () => {
  it('autorise Google Fonts et interdit l’encadrement', () => {
    const csp = buildCsp(false)
    expect(csp).toContain('https://fonts.googleapis.com')
    expect(csp).toContain('https://fonts.gstatic.com')
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).not.toContain('unsafe-eval')
    expect(buildCsp(true)).toContain('ws:')
  })
})
