import { describe, expect, it } from 'vitest'
import { CARD_FORMATS, CARD_THEMES, contrast, formatById, themeById } from '../app/utils/cardThemes'

describe('thèmes de carte', () => {
  it('au moins 8 thèmes aux identifiants et noms uniques', () => {
    expect(CARD_THEMES.length).toBeGreaterThanOrEqual(8)
    expect(new Set(CARD_THEMES.map((t) => t.id)).size).toBe(CARD_THEMES.length)
    expect(new Set(CARD_THEMES.map((t) => t.name)).size).toBe(CARD_THEMES.length)
  })

  // Rapport de contraste WCAG ≥ 4,5:1 (texte normal AA) pour chaque paire texte/fond affichée sur la carte.
  for (const t of CARD_THEMES) {
    it(`contraste lisible : ${t.name}`, () => {
      expect(contrast(t.text, t.card), 'message sur la carte').toBeGreaterThanOrEqual(4.5)
      expect(contrast(t.accentText, t.accent), "titre sur le bandeau d'accent").toBeGreaterThanOrEqual(4.5)
      expect(contrast(t.pillText, t.pill), "texte de l'encart du lien").toBeGreaterThanOrEqual(4.5)
    })
  }

  it('retombe sur le thème et le format par défaut si la valeur mémorisée est inconnue', () => {
    expect(themeById('nimporte-quoi').id).toBe('violet')
    expect(themeById(null).id).toBe('violet')
    expect(formatById('x').id).toBe('story')
  })

  it('formats exportés : Story 1080×1920 et Carré 1080×1080', () => {
    expect(CARD_FORMATS.map((f) => [f.id, f.width, f.height])).toEqual([['story', 1080, 1920], ['square', 1080, 1080]])
  })
})
