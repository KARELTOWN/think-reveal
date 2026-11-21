<script setup lang="ts">
const props = defineProps<{ body: string; username: string; link: string; color: string }>()
const canvas = ref<HTMLCanvasElement>()
const W = 1080
const H = 1920

// Coupe un mot plus large que la carte (sans espace) en morceaux qui tiennent sur une ligne.
function chop(ctx: CanvasRenderingContext2D, word: string, maxW: number) {
  const pieces: string[] = []
  let cur = ''
  for (const ch of Array.from(word)) {
    if (cur && ctx.measureText(cur + ch).width > maxW) { pieces.push(cur); cur = ch } else cur += ch
  }
  if (cur) pieces.push(cur)
  return pieces
}
function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  const lines: string[] = []
  for (const para of text.split('\n')) {
    let line = ''
    for (const raw of para.split(/\s+/)) {
      for (const word of ctx.measureText(raw).width > maxW ? chop(ctx, raw, maxW) : [raw]) {
        const test = line ? `${line} ${word}` : word
        if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = word } else line = test
      }
    }
    lines.push(line)
  }
  return lines
}
function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.closePath()
}

async function draw() {
  const c = canvas.value
  if (!c) return
  try { await Promise.all([document.fonts.load("800 40px 'Bricolage Grotesque'"), document.fonts.load("700 40px 'Bricolage Grotesque'"), document.fonts.load("700 40px 'DM Sans'")]) } catch {}
  const ctx = c.getContext('2d')!
  ctx.fillStyle = props.color
  ctx.fillRect(0, 0, W, H)

  const cardX = 90, cardW = W - 180, pad = 64, headH = 150
  let size = 76
  const font = (s: number) => `700 ${s}px 'Bricolage Grotesque', 'DM Sans', sans-serif`
  let lines: string[] = []
  for (; size >= 44; size -= 4) {
    ctx.font = font(size)
    lines = wrap(ctx, props.body, cardW - pad * 2)
    if (lines.length * size * 1.22 <= 900) break
  }
  const bodyH = lines.length * size * 1.22
  const cardH = headH + pad + bodyH + pad
  const cardY = Math.round((H - cardH) / 2) - 40

  ctx.save()
  ctx.shadowColor = 'rgba(23,20,43,.28)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 24
  ctx.fillStyle = '#fff'; rr(ctx, cardX, cardY, cardW, cardH, 56); ctx.fill()
  ctx.restore()
  ctx.save()
  rr(ctx, cardX, cardY, cardW, cardH, 56); ctx.clip()
  ctx.fillStyle = '#FFD84D'; ctx.fillRect(cardX, cardY, cardW, headH)
  ctx.restore()

  ctx.fillStyle = '#17142B'; rr(ctx, cardX + pad, cardY + 48, 54, 54, 16); ctx.fill()
  ctx.strokeStyle = '#FFD84D'; ctx.lineWidth = 5; ctx.lineJoin = 'round'
  ctx.beginPath(); ctx.moveTo(cardX + pad + 13, cardY + 62); ctx.lineTo(cardX + pad + 41, cardY + 62); ctx.lineTo(cardX + pad + 41, cardY + 84); ctx.lineTo(cardX + pad + 24, cardY + 84); ctx.lineTo(cardX + pad + 13, cardY + 92); ctx.closePath(); ctx.stroke()
  ctx.fillStyle = '#17142B'; ctx.textBaseline = 'middle'; ctx.font = "700 36px 'DM Sans', sans-serif"
  ctx.fillText(`Message anonyme pour @${props.username}`, cardX + pad + 78, cardY + headH / 2)

  ctx.textBaseline = 'top'; ctx.font = font(size)
  lines.forEach((l, i) => ctx.fillText(l, cardX + pad, cardY + headH + pad + i * size * 1.22))

  ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.textBaseline = 'alphabetic'
  ctx.font = "700 40px 'Bricolage Grotesque', sans-serif"
  ctx.fillText('Envoie-moi un message anonyme :', W / 2, cardY + cardH + 130)
  ctx.font = "800 48px 'Bricolage Grotesque', sans-serif"
  ctx.fillText(props.link, W / 2, cardY + cardH + 198)
  ctx.font = "700 34px 'DM Sans', sans-serif"; ctx.globalAlpha = .85
  ctx.fillText('THR · Ce qu’ils pensent est révélé', W / 2, H - 90)
  ctx.globalAlpha = 1; ctx.textAlign = 'left'
}

function toBlob(): Promise<Blob> {
  return new Promise((res, rej) => canvas.value!.toBlob((b) => (b ? res(b) : rej(new Error('export'))), 'image/png'))
}
defineExpose({ toBlob })
onMounted(draw)
watch(() => [props.body, props.color, props.username, props.link], draw)
</script>

<template>
  <canvas ref="canvas" :width="W" :height="H" role="img" :aria-label="`Aperçu : ${body}`" style="width:100%;max-width:280px;height:auto;aspect-ratio:9/16;border-radius:22px;display:block;margin:0 auto" />
</template>
