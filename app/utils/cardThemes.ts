/**
 * Thèmes des cartes image (données pures, sans canvas) : le dessin est dans cardRender.ts.
 * Chaque paire texte/fond ci-dessous est vérifiée par tests/cardThemes.test.ts (contraste WCAG ≥ 4,5:1).
 */
export type DecoKind = 'blobs' | 'rays' | 'stars' | 'rings' | 'bubbles' | 'waves' | 'dots' | 'triangles' | 'aurora' | 'paper' | 'grid'

export interface CardTheme {
  id: string
  name: string
  /** Dégradé du fond : couleurs de haut-gauche à bas-droite. */
  bg: string[]
  deco: DecoKind
  /** Couleurs des formes décoratives (rgba ou hex). */
  decoColors: string[]
  /** Intensité du grain (0 à 0,08). */
  grain: number
  /** Carte du message. */
  card: string
  text: string
  /** Bandeau d'en-tête de la carte (accent coloré) et couleur de son texte. */
  accent: string
  accentText: string
  /** Encart du lien, sous la carte. */
  pill: string
  pillText: string
  /** Police du message. */
  font: { family: string; weight: number }
}

export const CARD_THEMES: CardTheme[] = [
  { id: 'violet', name: 'Violet révélé', bg: ['#6B4DFF', '#5B3DF5', '#2B1A94'], deco: 'blobs', decoColors: ['#FFFFFF', '#FFD84D'], grain: 0.04, card: '#FFFFFF', text: '#17142B', accent: '#FFD84D', accentText: '#17142B', pill: '#17142B', pillText: '#FFFFFF', font: { family: "'Bricolage Grotesque'", weight: 700 } },
  { id: 'soleil', name: 'Soleil', bg: ['#FFE066', '#FFD84D', '#FF9F43'], deco: 'rays', decoColors: ['#FFFFFF'], grain: 0.035, card: '#FFFFFF', text: '#17142B', accent: '#17142B', accentText: '#FFD84D', pill: '#17142B', pillText: '#FFFFFF', font: { family: "'Bricolage Grotesque'", weight: 800 } },
  { id: 'minuit', name: 'Minuit', bg: ['#17142B', '#241C57', '#3B2A8C'], deco: 'stars', decoColors: ['#FFFFFF', '#FFD84D'], grain: 0.05, card: '#231F45', text: '#F7F5FF', accent: '#FFD84D', accentText: '#17142B', pill: '#FFD84D', pillText: '#17142B', font: { family: "'Bricolage Grotesque'", weight: 700 } },
  { id: 'corail', name: 'Corail', bg: ['#FF7A59', '#F0486B', '#B8267A'], deco: 'rings', decoColors: ['#FFFFFF'], grain: 0.04, card: '#FFFFFF', text: '#2A0F1F', accent: '#B8267A', accentText: '#FFFFFF', pill: '#2A0F1F', pillText: '#FFFFFF', font: { family: "'DM Sans'", weight: 700 } },
  { id: 'menthe', name: 'Menthe fraîche', bg: ['#2CC9A0', '#0F8F6B', '#0A5A5E'], deco: 'bubbles', decoColors: ['#FFFFFF'], grain: 0.03, card: '#F3FFFA', text: '#08302A', accent: '#FFD84D', accentText: '#17142B', pill: '#08302A', pillText: '#F3FFFA', font: { family: "'Bricolage Grotesque'", weight: 700 } },
  { id: 'ocean', name: 'Océan', bg: ['#38BDF8', '#2563EB', '#1E2F97'], deco: 'waves', decoColors: ['#FFFFFF'], grain: 0.03, card: '#FFFFFF', text: '#0B1F44', accent: '#0B1F44', accentText: '#FFFFFF', pill: '#0B1F44', pillText: '#FFFFFF', font: { family: "'DM Sans'", weight: 700 } },
  { id: 'bonbon', name: 'Bonbon', bg: ['#FFD3EA', '#E7D2FF', '#C9D8FF'], deco: 'dots', decoColors: ['#FFFFFF', '#5B3DF5'], grain: 0.025, card: '#FFFFFF', text: '#3B1C5A', accent: '#5B3DF5', accentText: '#FFFFFF', pill: '#5B3DF5', pillText: '#FFFFFF', font: { family: "'Bricolage Grotesque'", weight: 800 } },
  { id: 'geometrie', name: 'Géométrie', bg: ['#F7F5FF', '#E8E3FF', '#D9D2FA'], deco: 'triangles', decoColors: ['#5B3DF5', '#FFD84D', '#17142B'], grain: 0.025, card: '#FFFFFF', text: '#17142B', accent: '#5B3DF5', accentText: '#FFFFFF', pill: '#17142B', pillText: '#FFFFFF', font: { family: "'Bricolage Grotesque'", weight: 700 } },
  { id: 'aurore', name: 'Aurore', bg: ['#0B1026', '#12183A', '#0B1026'], deco: 'aurora', decoColors: ['#34D399', '#8B5CF6', '#22D3EE'], grain: 0.045, card: '#F8FAFC', text: '#0F172A', accent: '#6D28D9', accentText: '#FFFFFF', pill: '#F8FAFC', pillText: '#0F172A', font: { family: "'DM Sans'", weight: 700 } },
  { id: 'papier', name: 'Papier', bg: ['#FFF6E5', '#FFEFD2', '#FBE3B8'], deco: 'paper', decoColors: ['#5B3DF5', '#E8503A'], grain: 0.06, card: '#FFFFFF', text: '#17142B', accent: '#B83222', accentText: '#FFFFFF', pill: '#17142B', pillText: '#FFF6E5', font: { family: "'DM Sans'", weight: 500 } },
  { id: 'neon', name: 'Néon', bg: ['#0A0716', '#1A0B3B', '#3A0F5C'], deco: 'grid', decoColors: ['#FF3DAF', '#22D3EE', '#FFD84D'], grain: 0.04, card: '#16102F', text: '#FFFFFF', accent: '#FF3DAF', accentText: '#17142B', pill: '#22D3EE', pillText: '#0A0716', font: { family: "'Bricolage Grotesque'", weight: 700 } },
]

export const DEFAULT_THEME_ID = 'violet'
export function themeById(id: string | null | undefined): CardTheme {
  return CARD_THEMES.find((t) => t.id === id) ?? CARD_THEMES[0]!
}

export type CardFormatId = 'story' | 'square'
export interface CardFormat { id: CardFormatId; label: string; hint: string; width: number; height: number }
export const CARD_FORMATS: CardFormat[] = [
  { id: 'story', label: 'Story', hint: '1080 × 1920', width: 1080, height: 1920 },
  { id: 'square', label: 'Carré', hint: '1080 × 1080', width: 1080, height: 1080 },
]
export function formatById(id: string | null | undefined): CardFormat {
  return CARD_FORMATS.find((f) => f.id === id) ?? CARD_FORMATS[0]!
}

function lin(c: number) {
  const s = c / 255
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
}
/** Luminance relative WCAG d'une couleur #RRGGBB. */
export function luminance(hex: string): number {
  const n = parseInt(hex.replace('#', ''), 16)
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255)
}
/** Rapport de contraste WCAG entre deux couleurs #RRGGBB (de 1 à 21). */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}
