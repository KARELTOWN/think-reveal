/**
 * Mise en page du texte des cartes image : module pur (aucune dépendance au DOM ni au canvas).
 * La largeur du texte est fournie par `measure(texte, taillePolice)` (canvas en vrai, simulée dans les tests).
 */
export type Measure = (text: string, fontSize: number) => number

export const ELLIPSIS = '…'
const MAX_CHARS = 4000

/** Découpe en « caractères perçus » : un emoji composé ou une lettre accentuée décomposée reste d'un bloc. */
export function splitGraphemes(text: string): string[] {
  const Seg = (Intl as { Segmenter?: new (l?: string, o?: { granularity: string }) => { segment: (s: string) => Iterable<{ segment: string }> } }).Segmenter
  if (Seg) {
    try {
      return Array.from(new Seg(undefined, { granularity: 'grapheme' }).segment(text), (s) => s.segment)
    } catch { /* repli ci-dessous */ }
  }
  return Array.from(text)
}

/** Normalise : fins de ligne unifiées, caractères de contrôle retirés, espaces multiples réduits, pas plus d'une ligne vide d'affilée. */
export function normalizeText(text: string): string {
  return text
    .replace(/\r\n?|\u2028|\u2029/g, '\n')
    // Retire les caractères de contrôle et les espaces de largeur nulle (sauf le liant ZWJ des emojis).
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b\u200c\u2060\ufeff]/g, '')
    .replace(/[^\S\n]+/g, ' ')
    .split('\n')
    .map((l) => l.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Coupe un mot trop large en morceaux qui tiennent chacun dans maxWidth (au moins un caractère par morceau). */
export function chopWord(word: string, maxWidth: number, fontSize: number, measure: Measure): string[] {
  const pieces: string[] = []
  let cur = ''
  for (const g of splitGraphemes(word)) {
    if (cur && measure(cur + g, fontSize) > maxWidth) {
      pieces.push(cur)
      cur = g
    } else cur += g
  }
  if (cur) pieces.push(cur)
  return pieces
}

/** Découpe le texte en lignes de largeur ≤ maxWidth (sauf un unique caractère plus large que la zone). S'arrête dès que plus de maxLines lignes sont produites. */
export function wrapText(text: string, maxWidth: number, fontSize: number, measure: Measure, maxLines = Infinity): string[] {
  const clean = normalizeText(text)
  if (!clean) return []
  const lines: string[] = []
  for (const para of clean.split('\n')) {
    if (!para) {
      lines.push('')
      continue
    }
    let line = ''
    for (const raw of para.split(' ')) {
      const parts = measure(raw, fontSize) > maxWidth ? chopWord(raw, maxWidth, fontSize, measure) : [raw]
      for (const word of parts) {
        const test = line ? `${line} ${word}` : word
        if (line && measure(test, fontSize) > maxWidth) {
          lines.push(line)
          line = word
          if (lines.length > maxLines) return lines // zone déjà dépassée : inutile d'aller plus loin
        } else line = test
      }
    }
    lines.push(line)
  }
  return lines
}

/** Raccourcit une ligne avec « … » jusqu'à ce qu'elle tienne dans maxWidth. */
export function ellipsize(line: string, maxWidth: number, fontSize: number, measure: Measure): string {
  const gs = splitGraphemes(line.replace(/[\s.…]+$/u, ''))
  while (gs.length && measure(gs.join('') + ELLIPSIS, fontSize) > maxWidth) gs.pop()
  return gs.join('').replace(/\s+$/u, '') + ELLIPSIS
}

export interface FitOptions {
  text: string
  maxWidth: number
  maxHeight: number
  measure: Measure
  maxSize: number
  minSize: number
  /** Pas de recherche en px (défaut 2). */
  step?: number
  /** Interligne en multiple de la taille (défaut 1,22). */
  lineHeight?: number
}
export interface FitResult {
  fontSize: number
  lineHeight: number
  lines: string[]
  /** Hauteur occupée par les lignes. */
  height: number
  /** Vrai si le texte a dû être tronqué avec « … » (même la taille minimale ne tenait pas). */
  truncated: boolean
}

/** Plus grande taille de police (entre minSize et maxSize) pour laquelle le texte tient dans la zone ; sinon texte tronqué avec « … » à minSize. */
export function fitText(o: FitOptions): FitResult {
  const lh = o.lineHeight ?? 1.22
  const step = Math.max(1, o.step ?? 2)
  const maxW = Math.max(1, o.maxWidth)
  // Plafond de sécurité : au-delà, le texte serait de toute façon tronqué (évite des calculs inutiles).
  const clean = Array.from(normalizeText(o.text)).slice(0, MAX_CHARS).join('').trim()
  if (!clean) return { fontSize: o.maxSize, lineHeight: lh, lines: [], height: 0, truncated: false }
  const fits = (size: number) => {
    const lines = wrapText(clean, maxW, size, o.measure, Math.floor(o.maxHeight / (size * lh)))
    return { lines, ok: lines.length * size * lh <= o.maxHeight }
  }
  for (let size = o.maxSize; size >= o.minSize; size -= step) {
    const r = fits(size)
    if (r.ok) return { fontSize: size, lineHeight: lh, lines: r.lines, height: r.lines.length * size * lh, truncated: false }
  }
  const size = o.minSize
  const maxLines = Math.max(1, Math.floor(o.maxHeight / (size * lh)))
  const lines = wrapText(clean, maxW, size, o.measure, maxLines).slice(0, maxLines)
  const last = lines.length - 1
  lines[last] = ellipsize(lines[last]!, maxW, size, o.measure)
  return { fontSize: size, lineHeight: lh, lines, height: lines.length * size * lh, truncated: true }
}

/** Une seule ligne : réduit la police jusqu'à minSize, puis tronque avec « … ». */
export function fitLine(text: string, maxWidth: number, maxSize: number, minSize: number, measure: Measure): { fontSize: number; text: string } {
  const clean = normalizeText(text).replace(/\n/g, ' ')
  for (let size = maxSize; size >= minSize; size -= 2) {
    if (measure(clean, size) <= maxWidth) return { fontSize: size, text: clean }
  }
  return { fontSize: minSize, text: ellipsize(clean, maxWidth, minSize, measure) }
}
