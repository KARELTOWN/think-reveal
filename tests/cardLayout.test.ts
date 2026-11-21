import { describe, expect, it } from 'vitest'
import { chopWord, fitLine, fitText, normalizeText, splitGraphemes, wrapText, type Measure } from '../app/utils/cardLayout'

// Mesure simulée : 0,55 em par caractère perçu (les emojis comptent 1,2 em), sans canvas.
const measure: Measure = (text, size) => splitGraphemes(text).reduce((w, g) => w + (/\p{Extended_Pictographic}/u.test(g) ? 1.2 : 0.55) * size, 0)

const area = { maxWidth: 808, maxHeight: 1000, measure, maxSize: 84, minSize: 40 }
const square = { maxWidth: 828, maxHeight: 440, measure, maxSize: 72, minSize: 30 }

function expectInside(r: ReturnType<typeof fitText>, o: { maxWidth: number; maxHeight: number }) {
  expect(r.height).toBeLessThanOrEqual(o.maxHeight + 1e-6)
  for (const l of r.lines) expect(measure(l, r.fontSize)).toBeLessThanOrEqual(o.maxWidth + 1e-6)
}

describe('fitText', () => {
  it('message court : grande police, une ou deux lignes', () => {
    const r = fitText({ ...area, text: 'Tu es vraiment drôle !' })
    expect(r.fontSize).toBe(84)
    expect(r.truncated).toBe(false)
    expect(r.lines.length).toBeLessThanOrEqual(2)
    expectInside(r, area)
  })

  it('500 caractères : police réduite mais tout tient, dans les deux formats', () => {
    const text = 'Lorem ipsum dolor sit amet. '.repeat(18).slice(0, 500)
    for (const a of [area, square]) {
      const r = fitText({ ...a, text })
      expect(r.fontSize).toBeLessThan(a.maxSize)
      expect(r.truncated).toBe(false)
      expectInside(r, a)
    }
  })

  it('mot de 100 lettres sans espace : coupé, jamais plus large que la zone', () => {
    const text = 'a'.repeat(100)
    for (const a of [area, square]) {
      const r = fitText({ ...a, text })
      expect(r.lines.length).toBeGreaterThan(1)
      expect(r.lines.join('')).toBe(text)
      expectInside(r, a)
    }
    const mixed = wrapText(`début ${'b'.repeat(100)} fin`, 300, 40, measure)
    expect(mixed[0]).toBe('début')
    for (const l of mixed) expect(measure(l, 40)).toBeLessThanOrEqual(300)
  })

  it('retours à la ligne conservés, espaces multiples réduits, lignes vides limitées', () => {
    const lines = wrapText('Salut\n\n\n\nça   va ?\r\n  bien  ', 808, 40, measure)
    expect(lines).toEqual(['Salut', '', 'ça va ?', 'bien'])
    const r = fitText({ ...area, text: 'un\ndeux\ntrois' })
    expect(r.lines).toEqual(['un', 'deux', 'trois'])
  })

  it('emojis et caractères composés ne sont jamais coupés en deux', () => {
    const family = '👨‍👩‍👧‍👦'
    const flag = '🇫🇷'
    const accent = 'é' // e + accent combinant
    expect(splitGraphemes(`${family}${flag}${accent}`)).toHaveLength(3)
    const text = (family + flag + accent).repeat(60)
    const r = fitText({ ...square, text })
    expectInside(r, square)
    expect(r.lines.join('')).toBe(text)
    for (const l of r.lines) expect(splitGraphemes(l).join('')).toBe(l)
    expect(chopWord(family.repeat(10), 200, 40, measure).every((p) => splitGraphemes(p).every((g) => g === family))).toBe(true)
  })

  it('texte vide ou blanc : aucune ligne', () => {
    for (const t of ['', '   ', '\n\n \t']) {
      const r = fitText({ ...area, text: t })
      expect(r.lines).toEqual([])
      expect(r.height).toBe(0)
      expect(r.truncated).toBe(false)
    }
  })

  it('texte trop long même à la taille minimale : tronqué avec « … » dans la zone', () => {
    const text = 'mot '.repeat(3000)
    for (const a of [area, square]) {
      const r = fitText({ ...a, text })
      expect(r.truncated).toBe(true)
      expect(r.fontSize).toBe(a.minSize)
      expect(r.lines[r.lines.length - 1]!.endsWith('…')).toBe(true)
      expectInside(r, a)
    }
  })

  it('zone minuscule : au moins une ligne, tronquée, sans dépasser en largeur', () => {
    const r = fitText({ text: 'Bonjour tout le monde', maxWidth: 120, maxHeight: 10, measure, maxSize: 40, minSize: 20 })
    expect(r.lines).toHaveLength(1)
    expect(r.truncated).toBe(true)
    expect(measure(r.lines[0]!, 20)).toBeLessThanOrEqual(120)
  })

  it('HTML et caractères spéciaux sont traités comme du texte', () => {
    const r = fitText({ ...area, text: '<img src=x onerror=alert(1)>' })
    expect(r.lines.join(' ')).toBe('<img src=x onerror=alert(1)>')
    expectInside(r, area)
  })
})

describe('fitLine / normalizeText', () => {
  it('réduit puis tronque une ligne unique', () => {
    expect(fitLine('court', 500, 40, 20, measure)).toEqual({ fontSize: 40, text: 'court' })
    const r = fitLine('x'.repeat(200), 400, 40, 20, measure)
    expect(r.text.endsWith('…')).toBe(true)
    expect(measure(r.text, r.fontSize)).toBeLessThanOrEqual(400)
  })
  it('normalise sans toucher au ZWJ des emojis', () => {
    expect(normalizeText('a​b﻿c')).toBe('abc')
    expect(normalizeText('👨‍👩')).toBe('👨‍👩')
  })
})
