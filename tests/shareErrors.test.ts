import { describe, expect, it } from 'vitest'
import { classifyShareError, otherShareMessage, SHARE_MESSAGES, shareErrorName } from '../app/utils/shareErrors'

const err = (name: string, message = 'x') => Object.assign(new Error(message), { name })

describe('classifyShareError', () => {
  it('AbortError : annulation par l\'utilisateur', () => {
    expect(classifyShareError(err('AbortError'))).toBe('abort')
  })
  it('NotAllowedError : geste expiré ou refusé', () => {
    expect(classifyShareError(err('NotAllowedError'))).toBe('gesture')
  })
  it('NotSupportedError et TypeError : partage de fichiers indisponible', () => {
    expect(classifyShareError(err('NotSupportedError'))).toBe('unsupported')
    expect(classifyShareError(new TypeError('share'))).toBe('unsupported')
  })
  it('DataError, InvalidStateError, erreurs inconnues : autre', () => {
    expect(classifyShareError(err('DataError'))).toBe('other')
    expect(classifyShareError(err('InvalidStateError'))).toBe('other')
    expect(classifyShareError(new Error('boom'))).toBe('other')
    expect(classifyShareError(undefined)).toBe('other')
    expect(classifyShareError(null)).toBe('other')
    expect(classifyShareError('texte')).toBe('other')
  })
  it('accepte un DOMException', () => {
    expect(classifyShareError(new DOMException('annulé', 'AbortError'))).toBe('abort')
    expect(classifyShareError(new DOMException('refusé', 'NotAllowedError'))).toBe('gesture')
  })
})

describe('messages', () => {
  it("un geste expiré ne conseille pas de télécharger", () => {
    expect(SHARE_MESSAGES.gesture).toMatch(/Touche à nouveau/)
    expect(SHARE_MESSAGES.gesture).not.toMatch(/télécharg/i)
  })
  it("l'ancien message générique n'apparaît plus et le nom de l'erreur est précisé", () => {
    const m = otherShareMessage(err('DataError'))
    expect(m).toContain('DataError')
    expect(m).not.toContain("n'a pas abouti")
    expect(shareErrorName(undefined)).toBe('UnknownError')
  })
})
