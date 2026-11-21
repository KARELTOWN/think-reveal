import { drawCard, loadCardFonts } from '~/utils/cardRender'
import { createExportCache, exportKey, type ExportSpec } from '~/utils/exportCache'
import { debounce } from '~/utils/debounce'
import { runWhenIdle } from '~/utils/idleQueue'
import type { CardFormatId } from '~/utils/cardThemes'

const PREPARE_DELAY_MS = 250

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((res, rej) => {
    try {
      canvas.toBlob((b) => (b ? res(b) : rej(new Error('export'))), 'image/png')
    } catch (e) { rej(e) }
  })
}

/**
 * Image PNG de la carte, préparée au repos (après un court délai anti-rebond à chaque changement de thème, de format,
 * de texte ou de lien) et gardée en cache. Au clic, `peek()` donne le fichier tout de suite : aucun calcul dans le geste
 * de l'utilisateur, ce qui est la condition pour que navigator.share et le presse-papiers acceptent l'appel.
 * Les temps de dessin et d'encodage sont publiés en « User Timing » (performance.getEntriesByType('measure')).
 */
export function useCardExport(spec: () => ExportSpec, enabled: Ref<boolean>) {
  const version = ref(0)
  const canvases = new Map<string, HTMLCanvasElement>() // un canvas par format, réutilisé

  async function render(s: ExportSpec): Promise<Blob> {
    const t0 = performance.now()
    await loadCardFonts() // 1 s au plus, puis polices de secours
    let canvas = canvases.get(s.format)
    if (!canvas) { canvas = document.createElement('canvas'); canvases.set(s.format, canvas) }
    const t1 = performance.now()
    drawCard(canvas, { body: s.body, username: s.username, link: s.link }, s.theme, s.format as CardFormatId, 1)
    const t2 = performance.now()
    const blob = await canvasToBlob(canvas)
    const t3 = performance.now()
    try {
      performance.measure(`thr:export:${s.theme}:${s.format}`, { start: t0, end: t3, detail: { fontsMs: Math.round(t1 - t0), drawMs: Math.round(t2 - t1), encodeMs: Math.round(t3 - t2), bytes: blob.size } })
    } catch { /* User Timing indisponible */ }
    return blob
  }

  const cache = createExportCache<Blob>(render, { max: 6, onChange: () => { version.value++ } })
  const current = () => spec()

  /** Fichier prêt pour la carte actuelle (jamais de calcul). */
  const peek = () => cache.peek(current())
  /** Fichier de la carte actuelle : tout de suite si prêt, sinon généré en priorité. */
  const request = () => cache.request(current())
  const ready = computed(() => { void version.value; return cache.peek(spec()) !== undefined })

  const prepare = debounce(() => {
    if (!enabled.value) return
    const s = current()
    runWhenIdle(() => cache.prefetch(s))
  }, PREPARE_DELAY_MS)

  // Toute modification de la carte (clé de cache) ou la fin de la révélation relance la préparation.
  watch(() => [exportKey(spec()), enabled.value], () => { if (enabled.value) prepare() })
  onMounted(prepare)
  onBeforeUnmount(() => { prepare.cancel(); cache.clear(); canvases.clear() })

  return { ready, peek, request, cache }
}
