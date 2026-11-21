import { describe, it, expect, vi } from 'vitest'

vi.stubGlobal('createError', (e: any) => Object.assign(new Error(e.statusMessage), e))
let rawBody: string | undefined
let headers: Record<string, string> = {}
vi.stubGlobal('readRawBody', async () => rawBody)
vi.stubGlobal('getRequestHeader', (_e: any, h: string) => headers[h])
vi.stubGlobal('getRouterParam', (e: any, n: string) => e.params?.[n])

const { readJsonObject, requireString, requireUuidParam, isUuid, USERNAME_RE } = await import('../server/utils/validate')
const { containsLink } = await import('../server/utils/content')
const { tooManyAttempts, resetAttempts } = await import('../server/utils/attempts')

const body = (raw: string | undefined, h: Record<string, string> = {}) => {
  rawBody = raw
  headers = h
  return readJsonObject({})
}

describe('readJsonObject', () => {
  it('accepte un objet JSON', async () => {
    expect(await body('{"a":1}')).toEqual({ a: 1 })
  })
  it.each([undefined, '', 'pas du json', '[]', '"x"', 'null', '42'])('400 pour %j', async (raw) => {
    await expect(body(raw as any)).rejects.toMatchObject({ statusCode: 400 })
  })
  it('413 si le corps est trop gros (en-tête ou taille réelle)', async () => {
    await expect(body('{}', { 'content-length': '999999' })).rejects.toMatchObject({ statusCode: 413 })
    await expect(body(JSON.stringify({ a: 'x'.repeat(5000) }))).rejects.toMatchObject({ statusCode: 413 })
  })
  it('requireString refuse les types inattendus', () => {
    expect(requireString({ a: 'x' }, 'a', 'm')).toBe('x')
    expect(() => requireString({ a: 1 }, 'a', 'm')).toThrow('m')
    expect(() => requireString({ a: { $ne: 1 } }, 'a', 'm')).toThrow('m')
  })
})

describe('identifiants', () => {
  it('UUID', () => {
    expect(isUuid('123e4567-e89b-12d3-a456-426614174000')).toBe(true)
    expect(isUuid('abc')).toBe(false)
    expect(isUuid("1' or '1'='1")).toBe(false)
    expect(() => requireUuidParam({ params: { id: 'nope' } })).toThrow(/invalide/)
    expect(requireUuidParam({ params: { id: '123e4567-e89b-12d3-a456-426614174000' } })).toBeTruthy()
  })
  it('pseudo', () => {
    expect(USERNAME_RE.test('ab')).toBe(false)
    expect(USERNAME_RE.test('abc_12')).toBe(true)
    expect(USERNAME_RE.test('a.b.c')).toBe(false)
  })
})

describe('filtre de liens', () => {
  it.each(['vois https://x.co/a', 'www.exemple.fr', 'va sur bit.ly/abc', 'ex.COM', 'http://1.2.3.4'])('rejette %s', (t) => {
    expect(containsLink(t)).toBe(true)
  })
  it.each(['Salut, tu es top !', 'Il est 12.30 ok', 'a.b'])('accepte %s', (t) => {
    expect(containsLink(t)).toBe(false)
  })
})

describe('limiteur de tentatives', () => {
  it('bloque au-delà du maximum puis libère après la fenêtre', () => {
    resetAttempts()
    for (let i = 0; i < 3; i++) expect(tooManyAttempts('k', 3, 1000, 0)).toBe(false)
    expect(tooManyAttempts('k', 3, 1000, 10)).toBe(true)
    expect(tooManyAttempts('autre', 3, 1000, 10)).toBe(false)
    expect(tooManyAttempts('k', 3, 1000, 2000)).toBe(false)
  })
})
