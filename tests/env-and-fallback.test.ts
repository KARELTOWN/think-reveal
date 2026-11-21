import { describe, it, expect, vi } from 'vitest'
import { envProblems } from '../server/utils/env'

const good = {
  NUXT_SESSION_PASSWORD: 'x'.repeat(32),
  SENDER_HASH_SECRET: 'y'.repeat(32),
  OTP_HASH_SECRET: 'z'.repeat(32),
  DATABASE_URL: 'postgres://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
} as NodeJS.ProcessEnv

describe('validation de l’environnement', () => {
  it('accepte une configuration valide', () => {
    expect(envProblems('app', good)).toEqual([])
  })
  it('signale les variables manquantes, trop courtes ou invalides', () => {
    const p = envProblems('app', { ...good, NUXT_SESSION_PASSWORD: 'court', SENDER_HASH_SECRET: undefined, DATABASE_URL: 'mysql://x', REDIS_URL: 'pas une url' })
    expect(p).toHaveLength(4)
    expect(p.join(' ')).toMatch(/NUXT_SESSION_PASSWORD trop court/)
    expect(p.join(' ')).toMatch(/SENDER_HASH_SECRET manquant/)
    expect(p.join(' ')).toMatch(/DATABASE_URL invalide/)
    expect(p.join(' ')).toMatch(/REDIS_URL invalide/)
  })
  it('exige OTP_HASH_SECRET, et la clé Turnstile en production', () => {
    expect(envProblems('app', { ...good, OTP_HASH_SECRET: undefined }).join(' ')).toMatch(/OTP_HASH_SECRET manquant/)
    expect(envProblems('app', { ...good, NODE_ENV: 'production' } as NodeJS.ProcessEnv).join(' ')).toMatch(/TURNSTILE_SECRET_KEY manquant/)
    expect(envProblems('app', { ...good, NODE_ENV: 'production', TURNSTILE_SECRET_KEY: 'k' } as NodeJS.ProcessEnv)).toEqual([])
  })
  it('le worker n’exige que la base et Redis', () => {
    expect(envProblems('worker', { DATABASE_URL: good.DATABASE_URL, REDIS_URL: good.REDIS_URL } as NodeJS.ProcessEnv)).toEqual([])
    expect(envProblems('worker', {} as NodeJS.ProcessEnv)).toHaveLength(2)
  })
})

describe('limite d’envoi : repli si Redis est indisponible', () => {
  it('compte en mémoire et journalise au lieu de bloquer ou de planter', async () => {
    vi.resetModules()
    process.env.REDIS_URL = 'redis://127.0.0.1:1' // port fermé
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { checkSendLimits } = await import('../server/utils/sendLimit')
    const results: string[] = []
    for (let i = 0; i < 11; i++) results.push((await checkSendLimits('hash-fallback', 'user-fallback')).status)
    expect(results).toEqual([...Array(10).fill('ok'), 'sender'])
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})
