/**
 * Dessin canvas des cartes image (aperçu, export PNG et vignettes utilisent le même code).
 * La mise en page du texte vient de cardLayout.ts ; les couleurs, de cardThemes.ts.
 */
import { fitLine, fitText } from './cardLayout'
import { formatById, themeById, type CardFormatId, type CardTheme } from './cardThemes'

type Ctx = CanvasRenderingContext2D

const EMOJI_FONTS = "'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji'"
const bodyFont = (t: CardTheme, size: number) => `${t.font.weight} ${size}px ${t.font.family}, 'DM Sans', ${EMOJI_FONTS}, sans-serif`
const uiFont = (weight: number, size: number, family = "'DM Sans'") => `${weight} ${size}px ${family}, ${EMOJI_FONTS}, sans-serif`

/** Générateur pseudo-aléatoire déterministe : le même thème donne toujours le même fond. */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const seedOf = (s: string) => Array.from(s).reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7)
const alpha = (hex: string, a: number) => {
  const n = parseInt(hex.replace('#', ''), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

export function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.closePath()
}

/** Délai maximal d'attente des polices Google : au-delà, on dessine avec les polices de secours plutôt que de bloquer. */
export const FONT_WAIT_MS = 1000
let fontsLoaded = false

/**
 * Charge les polices du site avant de dessiner (sinon le canvas utiliserait une police de secours).
 * N'attend jamais plus de `timeoutMs` (réseau lent, Google Fonts bloqué) ; une fois chargées, les appels suivants sont immédiats.
 */
export async function loadCardFonts(timeoutMs = FONT_WAIT_MS) {
  if (fontsLoaded || typeof document === 'undefined' || !document.fonts) return
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const loading = Promise.all([
      document.fonts.load("800 40px 'Bricolage Grotesque'"),
      document.fonts.load("700 40px 'Bricolage Grotesque'"),
      document.fonts.load("700 40px 'DM Sans'"),
      document.fonts.load("500 40px 'DM Sans'"),
    ]).then(() => true)
    const timeout = new Promise<false>((res) => { timer = setTimeout(() => res(false), timeoutMs) })
    fontsLoaded = await Promise.race([loading, timeout])
  } catch { /* polices de secours */ } finally {
    clearTimeout(timer)
  }
}

// ---------------------------------------------------------------- fonds

function gradient(ctx: Ctx, t: CardTheme, W: number, H: number) {
  const g = ctx.createLinearGradient(0, 0, W * 0.55, H)
  t.bg.forEach((c, i) => g.addColorStop(t.bg.length === 1 ? 0 : i / (t.bg.length - 1), c))
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
}

function radial(ctx: Ctx, x: number, y: number, r: number, color: string, a: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, alpha(color, a))
  g.addColorStop(1, alpha(color, 0))
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

const DECO: Record<CardTheme['deco'], (ctx: Ctx, t: CardTheme, W: number, H: number, r: () => number) => void> = {
  blobs(ctx, t, W, H, r) {
    const [c1, c2] = t.decoColors as [string, string]
    radial(ctx, W * 0.9, H * 0.08, W * 0.75, c1, 0.2)
    radial(ctx, W * 0.05, H * 0.55, W * 0.7, c2, 0.16)
    radial(ctx, W * 0.8, H * 0.95, W * 0.8, c1, 0.14)
    for (let i = 0; i < 6; i++) radial(ctx, r() * W, r() * H, 120 + r() * 220, c1, 0.08 + r() * 0.06)
  },
  rays(ctx, t, W, H) {
    const cx = W / 2
    const cy = H * 0.3
    const n = 18
    const R = Math.hypot(W, H)
    ctx.fillStyle = alpha(t.decoColors[0]!, 0.22)
    for (let i = 0; i < n; i += 2) {
      const a0 = (i / n) * Math.PI * 2
      const a1 = ((i + 1) / n) * Math.PI * 2
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.lineTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R)
      ctx.lineTo(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R)
      ctx.closePath()
      ctx.fill()
    }
    radial(ctx, cx, cy, W * 0.8, '#FFFFFF', 0.35)
  },
  stars(ctx, t, W, H, r) {
    const [w, y] = t.decoColors as [string, string]
    radial(ctx, W * 0.8, H * 0.12, W * 0.6, '#8B6BFF', 0.25)
    for (let i = 0; i < Math.round((W * H) / 9000); i++) {
      ctx.fillStyle = alpha(r() > 0.85 ? y : w, 0.25 + r() * 0.6)
      ctx.beginPath()
      ctx.arc(r() * W, r() * H, 1.2 + r() * 3, 0, Math.PI * 2)
      ctx.fill()
    }
    for (let i = 0; i < 7; i++) {
      const x = r() * W
      const yy = r() * H
      const s = 22 + r() * 26
      ctx.fillStyle = alpha(y, 0.75)
      ctx.beginPath()
      ctx.moveTo(x, yy - s)
      ctx.quadraticCurveTo(x, yy, x + s, yy)
      ctx.quadraticCurveTo(x, yy, x, yy + s)
      ctx.quadraticCurveTo(x, yy, x - s, yy)
      ctx.quadraticCurveTo(x, yy, x, yy - s)
      ctx.fill()
    }
  },
  rings(ctx, t, W, H) {
    ctx.strokeStyle = alpha(t.decoColors[0]!, 0.2)
    ctx.lineWidth = 16
    for (let i = 1; i <= 9; i++) {
      ctx.beginPath()
      ctx.arc(W * 0.95, H * 0.06, i * 150, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.lineWidth = 12
    for (let i = 1; i <= 5; i++) {
      ctx.beginPath()
      ctx.arc(W * 0.02, H * 0.96, i * 130, 0, Math.PI * 2)
      ctx.stroke()
    }
  },
  bubbles(ctx, t, W, H, r) {
    const c = t.decoColors[0]!
    const n = Math.round((W * H) / 52000)
    for (let i = 0; i < n; i++) {
      const rad = 16 + Math.pow(r(), 2) * 120
      const x = r() * W
      const y = r() * H
      ctx.fillStyle = alpha(c, 0.07 + r() * 0.08)
      ctx.beginPath()
      ctx.arc(x, y, rad, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = alpha(c, 0.3)
      ctx.lineWidth = 3
      ctx.stroke()
      ctx.fillStyle = alpha(c, 0.45)
      ctx.beginPath()
      ctx.ellipse(x - rad * 0.35, y - rad * 0.38, rad * 0.16, rad * 0.09, -0.7, 0, Math.PI * 2)
      ctx.fill()
    }
  },
  waves(ctx, t, W, H) {
    const c = t.decoColors[0]!
    for (let k = 0; k < 7; k++) {
      const base = H * (0.12 + k * 0.14)
      const amp = 26 + k * 7
      ctx.fillStyle = alpha(c, 0.07 + (k % 2) * 0.04)
      ctx.beginPath()
      ctx.moveTo(0, H)
      ctx.lineTo(0, base)
      for (let x = 0; x <= W; x += 20) ctx.lineTo(x, base + Math.sin(x / 150 + k * 1.7) * amp)
      ctx.lineTo(W, H)
      ctx.closePath()
      ctx.fill()
    }
  },
  dots(ctx, t, W, H) {
    const [light, brand] = t.decoColors as [string, string]
    const step = 84
    for (let row = 0, y = 30; y < H + step; row++, y += step) {
      for (let x = (row % 2) * (step / 2); x < W + step; x += step) {
        ctx.fillStyle = (row + Math.round(x / step)) % 5 === 0 ? alpha(brand, 0.22) : alpha(light, 0.75)
        ctx.beginPath()
        ctx.arc(x, y, 13, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  },
  triangles(ctx, t, W, H, r) {
    const s = 160
    const [a, b, c] = t.decoColors as [string, string, string]
    for (let y = -s; y < H + s; y += s) {
      for (let x = -s; x < W + s; x += s) {
        const p = r()
        if (p < 0.5) continue
        ctx.fillStyle = alpha(p < 0.7 ? a : p < 0.88 ? b : c, p < 0.88 ? 0.16 : 0.1)
        ctx.beginPath()
        if (r() > 0.5) {
          ctx.moveTo(x, y + s); ctx.lineTo(x + s, y + s); ctx.lineTo(x + s, y)
        } else {
          ctx.moveTo(x, y); ctx.lineTo(x + s, y + s); ctx.lineTo(x, y + s)
        }
        ctx.closePath()
        ctx.fill()
      }
    }
  },
  aurora(ctx, t, W, H, r) {
    ctx.globalCompositeOperation = 'screen'
    t.decoColors.forEach((c, i) => {
      for (let k = 0; k < 3; k++) radial(ctx, W * (0.1 + 0.4 * i + r() * 0.3), H * (0.1 + 0.28 * k + r() * 0.15), W * (0.55 + r() * 0.3), c, 0.38)
    })
    ctx.globalCompositeOperation = 'source-over'
  },
  paper(ctx, t, W, H) {
    ctx.strokeStyle = alpha(t.decoColors[0]!, 0.13)
    ctx.lineWidth = 3
    for (let y = 120; y < H; y += 70) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke()
    }
    ctx.strokeStyle = alpha(t.decoColors[1]!, 0.35)
    ctx.lineWidth = 4
    ctx.beginPath(); ctx.moveTo(52, 0); ctx.lineTo(52, H); ctx.stroke()
    ctx.fillStyle = alpha('#17142B', 0.12)
    for (let y = 200; y < H; y += 560) {
      ctx.beginPath(); ctx.arc(22, y, 12, 0, Math.PI * 2); ctx.fill()
    }
  },
  grid(ctx, t, W, H) {
    const [pink, cyan, sun] = t.decoColors as [string, string, string]
    const hz = H * 0.62
    const g = ctx.createLinearGradient(0, hz - 260, 0, hz)
    g.addColorStop(0, sun)
    g.addColorStop(1, pink)
    ctx.save()
    ctx.beginPath(); ctx.rect(0, 0, W, hz); ctx.clip()
    ctx.globalAlpha = 0.85
    ctx.fillStyle = g
    ctx.beginPath(); ctx.arc(W / 2, hz, 260, 0, Math.PI * 2); ctx.fill()
    ctx.restore()
    ctx.fillStyle = 'rgba(10,7,22,.92)'
    ctx.fillRect(0, hz, W, H - hz)
    ctx.strokeStyle = alpha(cyan, 0.55)
    ctx.lineWidth = 3
    for (let i = 0; i < 12; i++) {
      const y = hz + Math.pow(i / 11, 2.2) * (H - hz)
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke()
    }
    for (let i = -10; i <= 10; i++) {
      ctx.beginPath(); ctx.moveTo(W / 2 + i * 26, hz); ctx.lineTo(W / 2 + i * 190, H); ctx.stroke()
    }
    ctx.strokeStyle = alpha(pink, 0.9)
    ctx.lineWidth = 5
    ctx.beginPath(); ctx.moveTo(0, hz); ctx.lineTo(W, hz); ctx.stroke()
  },
}

/**
 * Grain : une petite tuile de bruit (256 × 256, même densité qu'avant : un grain pour 70 px) répétée sur tout le fond,
 * au lieu de ~30 000 rectangles tirés au sort à chaque dessin. Coordonnées entières et 3 niveaux de transparence :
 * moins d'appels de dessin, encodage PNG plus rapide et fichier plus léger, rendu indiscernable à l'œil.
 */
const GRAIN_TILE = 256
const grainTiles = new Map<number, HTMLCanvasElement>()
function grainTile(amount: number): HTMLCanvasElement {
  let tile = grainTiles.get(amount)
  if (!tile) {
    tile = document.createElement('canvas')
    tile.width = GRAIN_TILE
    tile.height = GRAIN_TILE
    const tc = tile.getContext('2d')!
    const r = rng(seedOf('grain'))
    const n = Math.round((GRAIN_TILE * GRAIN_TILE) / 70)
    for (let i = 0; i < n; i++) {
      const a = amount * (0.4 + Math.floor(r() * 3) / 2)
      tc.fillStyle = r() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`
      tc.fillRect(Math.floor(r() * GRAIN_TILE), Math.floor(r() * GRAIN_TILE), 1 + Math.floor(r() * 2), 1 + Math.floor(r() * 2))
    }
    grainTiles.set(amount, tile)
  }
  return tile
}
function grain(ctx: Ctx, amount: number, W: number, H: number) {
  ctx.fillStyle = ctx.createPattern(grainTile(amount), 'repeat')!
  ctx.fillRect(0, 0, W, H)
}

/** Fond du thème (dégradé + motif + grain) sur une zone W × H. Déterministe. `withGrain: false` pour les vignettes (grain invisible à cette taille). */
export function drawBackground(ctx: Ctx, t: CardTheme, W: number, H: number, withGrain = true) {
  const r = rng(seedOf(t.id))
  ctx.save()
  gradient(ctx, t, W, H)
  DECO[t.deco](ctx, t, W, H, r)
  if (withGrain) grain(ctx, t.grain, W, H)
  ctx.restore()
}

// ---------------------------------------------------------------- carte

interface Geo {
  W: number; H: number; cardX: number; cardW: number; pad: number; headH: number; barH: number
  bodyMaxH: number; bodyMinH: number; maxSize: number; minSize: number; gap: number; pillH: number; radius: number; tagline: boolean
}
const GEO: Record<CardFormatId, Geo> = {
  story: { W: 1080, H: 1920, cardX: 80, cardW: 920, pad: 64, headH: 150, barH: 14, bodyMaxH: 1000, bodyMinH: 260, maxSize: 84, minSize: 40, gap: 56, pillH: 280, radius: 56, tagline: true },
  square: { W: 1080, H: 1080, cardX: 70, cardW: 940, pad: 52, headH: 118, barH: 12, bodyMaxH: 430, bodyMinH: 150, maxSize: 72, minSize: 30, gap: 30, pillH: 176, radius: 48, tagline: false },
}

export interface CardContent { body: string; username: string; link: string }

/** Géométrie et texte ajusté : exposés pour les tests et la vérification « rien ne sort du cadre ». */
export function layoutCard(ctx: Ctx, t: CardTheme, content: CardContent, format: CardFormatId) {
  const g = GEO[format]
  const measure = (text: string, size: number) => {
    ctx.font = bodyFont(t, size)
    return ctx.measureText(text).width
  }
  const textW = g.cardW - g.pad * 2
  const fit = fitText({ text: content.body, maxWidth: textW, maxHeight: g.bodyMaxH, measure, maxSize: g.maxSize, minSize: g.minSize })
  const bodyH = Math.max(g.bodyMinH, fit.height)
  const cardH = g.headH + g.pad + bodyH + g.pad + g.barH
  const total = cardH + g.gap + g.pillH
  const cardY = Math.round((g.H - total) / 2)
  return { g, fit, bodyH, cardH, cardY, pillY: cardY + cardH + g.gap, textW }
}

/**
 * Dessine la carte complète (fond, carte, texte, encart du lien) sur le canvas, redimensionné au format.
 * `scale` (0 à 1) réduit la définition du canvas (aperçu à l'écran) sans changer la mise en page ; l'export utilise 1.
 */
export function drawCard(canvas: HTMLCanvasElement, content: CardContent, themeId: string, formatId: CardFormatId, scale = 1) {
  const t = themeById(themeId)
  const f = formatById(formatId)
  canvas.width = Math.round(f.width * scale)
  canvas.height = Math.round(f.height * scale)
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(canvas.width / f.width, 0, 0, canvas.height / f.height, 0, 0)
  const L = layoutCard(ctx, t, content, f.id)
  const { g, fit } = L
  ctx.clearRect(0, 0, g.W, g.H)
  drawBackground(ctx, t, g.W, g.H)

  // Carte + ombre
  ctx.save()
  ctx.shadowColor = 'rgba(10,8,30,.35)'; ctx.shadowBlur = 70; ctx.shadowOffsetY = 26
  ctx.fillStyle = t.card
  roundRect(ctx, g.cardX, L.cardY, g.cardW, L.cardH, g.radius); ctx.fill()
  ctx.restore()

  // Bandeau d'accent (haut) + filet d'accent (bas), découpés aux coins arrondis
  ctx.save()
  roundRect(ctx, g.cardX, L.cardY, g.cardW, L.cardH, g.radius); ctx.clip()
  ctx.fillStyle = t.accent
  ctx.fillRect(g.cardX, L.cardY, g.cardW, g.headH)
  ctx.fillRect(g.cardX, L.cardY + L.cardH - g.barH, g.cardW, g.barH)
  ctx.restore()

  // En-tête : pastille de bulle + titre (une seule ligne, réduit ou tronqué si le pseudo est long)
  const hy = L.cardY + g.headH / 2
  const ix = g.cardX + g.pad
  const ib = Math.round(g.headH * 0.36)
  ctx.fillStyle = t.accentText
  roundRect(ctx, ix, hy - ib / 2, ib, ib, ib * 0.3); ctx.fill()
  ctx.strokeStyle = t.accent; ctx.lineWidth = Math.max(3, ib * 0.09); ctx.lineJoin = 'round'
  const u = ib / 54
  const ox = ix + 13 * u
  const oy = hy - ib / 2 + 14 * u
  ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + 28 * u, oy); ctx.lineTo(ox + 28 * u, oy + 22 * u); ctx.lineTo(ox + 11 * u, oy + 22 * u); ctx.lineTo(ox, oy + 30 * u); ctx.closePath(); ctx.stroke()
  const titleX = ix + ib + 22
  const title = fitLine(`Message anonyme pour @${content.username}`, g.cardX + g.cardW - g.pad - titleX, g.headH * 0.25, 22, (s, size) => { ctx.font = uiFont(700, size); return ctx.measureText(s).width })
  ctx.fillStyle = t.accentText; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.font = uiFont(700, title.fontSize)
  ctx.fillText(title.text, titleX, hy + 2)

  // Message : centré verticalement dans sa zone, aligné à gauche
  ctx.fillStyle = t.text; ctx.textBaseline = 'top'; ctx.font = bodyFont(t, fit.fontSize)
  const top = L.cardY + g.headH + g.pad + (L.bodyH - fit.height) / 2
  const lh = fit.fontSize * fit.lineHeight
  fit.lines.forEach((line, i) => ctx.fillText(line, g.cardX + g.pad, top + i * lh + (lh - fit.fontSize) / 2))

  // Encart du lien
  ctx.fillStyle = t.pill
  roundRect(ctx, g.cardX, L.pillY, g.cardW, g.pillH, g.radius * 0.6); ctx.fill()
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = t.pillText
  const cx = g.cardX + g.cardW / 2
  const innerW = g.cardW - 80
  const l1 = fitUi(ctx, 'Envoie-moi un message anonyme :', innerW, 40, 26, 700, "'Bricolage Grotesque'")
  const l2 = fitUi(ctx, content.link, innerW, 56, 26, 800, "'Bricolage Grotesque'")
  const y1 = L.pillY + (g.tagline ? 92 : 64)
  ctx.font = uiFont(700, l1.fontSize, "'Bricolage Grotesque'"); ctx.fillText(l1.text, cx, y1)
  ctx.font = uiFont(800, l2.fontSize, "'Bricolage Grotesque'"); ctx.fillText(l2.text, cx, y1 + l2.fontSize + 22)
  if (g.tagline) {
    ctx.globalAlpha = 0.85; ctx.font = uiFont(700, 30)
    ctx.fillText('THR · Ce qu’ils pensent est révélé', cx, L.pillY + g.pillH - 38)
    ctx.globalAlpha = 1
  }
  ctx.textAlign = 'left'
  return L
}

function fitUi(ctx: Ctx, text: string, maxW: number, max: number, min: number, weight: number, family: string) {
  return fitLine(text, maxW, max, min, (s, size) => { ctx.font = uiFont(weight, size, family); return ctx.measureText(s).width })
}

/** Vignette de prévisualisation d'un thème (canvas 90 × 120) : vrai fond du thème + mini-carte. */
export function drawThumb(canvas: HTMLCanvasElement, t: CardTheme) {
  const w = 90
  const h = 120
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.save()
  ctx.scale(w / 1080, h / 1440)
  drawBackground(ctx, t, 1080, 1440, false)
  ctx.restore()
  const x = 12, y = 36, cw = w - 24, ch = 50
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2
  ctx.fillStyle = t.card
  roundRect(ctx, x, y, cw, ch, 7); ctx.fill()
  ctx.restore()
  ctx.save()
  roundRect(ctx, x, y, cw, ch, 7); ctx.clip()
  ctx.fillStyle = t.accent
  ctx.fillRect(x, y, cw, 13)
  ctx.restore()
  ctx.fillStyle = t.text
  ctx.globalAlpha = 0.85
  roundRect(ctx, x + 7, y + 21, cw - 14, 4, 2); ctx.fill()
  roundRect(ctx, x + 7, y + 30, cw - 24, 4, 2); ctx.fill()
  roundRect(ctx, x + 7, y + 39, cw - 34, 4, 2); ctx.fill()
  ctx.globalAlpha = 1
  ctx.fillStyle = t.pill
  roundRect(ctx, x, y + ch + 8, cw, 13, 5); ctx.fill()
}
