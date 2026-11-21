import { describe, it, expect } from 'vitest'
import { normalizeUsername, stripLeadingAt, validateUsername } from '../shared/utils/username'

describe('pseudo : normalisation', () => {
  it('retire les @ et espaces du début, passe en minuscules', () => {
    expect(normalizeUsername('@Karel_1')).toBe('karel_1')
    expect(normalizeUsername('  @@ Karel ')).toBe('karel')
    expect(stripLeadingAt('@@karel')).toBe('karel')
  })
  it("ne touche pas à un @ au milieu (il sera signalé par la validation)", () => {
    expect(normalizeUsername('ka@rel')).toBe('ka@rel')
  })
})

describe('pseudo : messages', () => {
  it('accepte un pseudo valide', () => {
    expect(validateUsername('karel_123')).toBeNull()
    expect(validateUsername('abc')).toBeNull()
    expect(validateUsername('a'.repeat(20))).toBeNull()
  })
  it('trop court', () => {
    expect(validateUsername('ab')).toBe('Il faut au moins 3 caractères.')
    expect(validateUsername('')).toBe('Il faut au moins 3 caractères.')
  })
  it('trop long', () => {
    expect(validateUsername('a'.repeat(21))).toBe('20 caractères maximum.')
  })
  it('liste les caractères non autorisés', () => {
    expect(validateUsername('ka.re-l')).toBe('Caractères non autorisés : « . », « - ». Utilise des lettres sans accent, des chiffres ou _.')
    expect(validateUsername('ka@rel')).toContain('« @ »')
    expect(validateUsername('ka rel')).toContain('« espace »')
    expect(validateUsername('élan')).toContain('« é »')
  })
  it('pseudo réservé', () => {
    expect(validateUsername('admin')).toBe('Ce nom est réservé, choisis-en un autre.')
  })
  it("« @kareltowanou123 » devient valide après normalisation, mais pas brut", () => {
    expect(validateUsername(normalizeUsername('@kareltowanou123'))).toBeNull()
    expect(validateUsername('@kareltowanou123')).toContain('« @ »')
  })
})
