import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

;(globalThis as any).createError = (e: any) => Object.assign(new Error(e.statusMessage), e)

const { verifyTurnstile } = await import('../server/utils/turnstile')
const event = {} as any
// Valeur factice : aucune vraie clé dans les tests.
const FAKE_SECRET = 'secret-factice-pour-tests'

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

describe('verifyTurnstile', () => {
  const env = { ...process.env }
  beforeEach(() => {
    process.env.TURNSTILE_SECRET_KEY = FAKE_SECRET
    ;(process.env as any).NODE_ENV = 'test'
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    process.env = { ...env }
  })

  it("accepte un jeton valide, envoie secret + response et pas d'IP", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ success: true }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(verifyTurnstile(event, 'jeton')).resolves.toBeUndefined()
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify')
    expect(init.method).toBe('POST')
    const params = init.body as URLSearchParams
    expect(params.get('secret')).toBe(FAKE_SECRET)
    expect(params.get('response')).toBe('jeton')
    expect(params.has('remoteip')).toBe(false)
  })

  it('refuse (400) un jeton rejeté ou expiré', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ success: false, 'error-codes': ['timeout-or-duplicate'] })))
    await expect(verifyTurnstile(event, 'jeton')).rejects.toMatchObject({ statusCode: 400, statusMessage: 'Vérification anti-robot échouée, réessaie.' })
  })

  it('refuse (400) un jeton absent sans appeler Cloudflare', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    for (const t of [undefined, null, '', '   ', 42]) {
      await expect(verifyTurnstile(event, t)).rejects.toMatchObject({ statusCode: 400 })
    }
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('renvoie 503 si le réseau échoue', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ECONNRESET')))
    await expect(verifyTurnstile(event, 'jeton')).rejects.toMatchObject({ statusCode: 503 })
    expect(console.error).toHaveBeenCalled()
  })

  it('renvoie 503 si Cloudflare répond en erreur HTTP', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({}, 500)))
    await expect(verifyTurnstile(event, 'jeton')).rejects.toMatchObject({ statusCode: 503 })
  })

  it('renvoie 503 si le délai est dépassé', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(Object.assign(new Error('timeout'), { name: 'TimeoutError' })))
    await expect(verifyTurnstile(event, 'jeton')).rejects.toMatchObject({ statusCode: 503 })
  })

  it('échoue fermé en production sans secret', async () => {
    delete process.env.TURNSTILE_SECRET_KEY
    ;(process.env as any).NODE_ENV = 'production'
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await expect(verifyTurnstile(event, 'jeton')).rejects.toMatchObject({ statusCode: 503 })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('contourne explicitement (journalisé) hors production sans secret', async () => {
    delete process.env.TURNSTILE_SECRET_KEY
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await expect(verifyTurnstile(event, undefined)).resolves.toBeUndefined()
    expect(console.warn).toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
