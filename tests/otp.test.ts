import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.stubGlobal('createError', (e: any) => Object.assign(new Error(e.statusMessage), e))
const sent: any[] = []
vi.mock('../server/queue/mail', () => ({ enqueueMail: async (j: any) => void sent.push(j) }))
process.env.NUXT_SESSION_PASSWORD = 'x'.repeat(32)
process.env.OTP_HASH_SECRET = 'o'.repeat(32)

const { setRateStore, createMemoryStore } = await import('../server/utils/rateLimit')
setRateStore(createMemoryStore()) // pas de Redis réel : compteurs d'échecs isolés par exécution
const { issueCode, verifyCode, hash } = await import('../server/utils/otp')
const code = () => /\b(\d{6})\b/.exec(sent.at(-1).text)![1]

describe('hash OTP (HMAC, clé dédiée)', () => {
  it('est déterministe, dépend de la clé et ne dépend pas de la clé de session', () => {
    const a = hash('a@b.com', '123456')
    expect(a).toMatch(/^[0-9a-f]{64}$/)
    expect(hash('a@b.com', '123456')).toBe(a)
    expect(hash('a@b.com', '123457')).not.toBe(a)
    process.env.NUXT_SESSION_PASSWORD = 'y'.repeat(32)
    expect(hash('a@b.com', '123456')).toBe(a)
    process.env.OTP_HASH_SECRET = 'p'.repeat(32)
    expect(hash('a@b.com', '123456')).not.toBe(a)
    process.env.OTP_HASH_SECRET = 'o'.repeat(32)
  })
  it('refuse une clé absente ou trop courte', () => {
    process.env.OTP_HASH_SECRET = 'court'
    expect(() => hash('a@b.com', '123456')).toThrow(/OTP_HASH_SECRET/)
    delete process.env.OTP_HASH_SECRET
    expect(() => hash('a@b.com', '123456')).toThrow(/OTP_HASH_SECRET/)
    process.env.OTP_HASH_SECRET = 'o'.repeat(32)
  })
})

describe('otp', () => {
  beforeEach(() => void (sent.length = 0))
  it('envoie un code, le valide une fois et crée l’utilisateur', async () => {
    await issueCode('A@B.com')
    const u = await verifyCode('a@b.com', code())
    expect(u.email).toBe('a@b.com')
    await expect(verifyCode('a@b.com', code())).rejects.toThrow()
  })
  it('refuse un mauvais code et bloque après 5 essais', async () => {
    await issueCode('c@d.com')
    const good = code()
    const bad = good === '000000' ? '111111' : '000000'
    for (let i = 0; i < 5; i++) await expect(verifyCode('c@d.com', bad)).rejects.toThrow()
    await expect(verifyCode('c@d.com', good)).rejects.toThrow()
  })
  it('limite le renvoi de code', async () => {
    await issueCode('e@f.com')
    await expect(issueCode('e@f.com')).rejects.toThrow(/Attends/)
  })
})

import { renderMail } from '../server/utils/mailTemplate'
describe('mail template', () => {
  it('échappe le HTML et produit une version texte', () => {
    const { html, text } = renderMail({ title: 'A <b>', paragraphs: ['x & y'], code: '123456', cta: { label: 'Go', url: 'https://t.co/?a=1&b=2' } })
    expect(html).not.toContain('<b>')
    expect(html).toContain('x &amp; y')
    expect(html).toContain('THR')
    expect(text).toContain('123456')
    expect(text).toContain('https://t.co/?a=1&b=2')
  })
})

import { buildNewMessagesMail } from '../server/utils/notifyMail'
describe('notification groupée', () => {
  it('singulier / pluriel, sans contenu de message', () => {
    expect(buildNewMessagesMail(1, 'https://thr.app').subject).toMatch(/un nouveau message/)
    const m = buildNewMessagesMail(4, 'https://thr.app/')
    expect(m.subject).toContain('4 nouveaux messages')
    expect(m.html).toContain('https://thr.app/messages')
  })
})
