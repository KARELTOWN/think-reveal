<script setup lang="ts">
import { drawCard, loadCardFonts } from '~/utils/cardRender'
import { formatById, type CardFormatId } from '~/utils/cardThemes'

const props = defineProps<{ body: string; username: string; link: string; theme: string; format: CardFormatId }>()
const emit = defineEmits<{ drawn: [] }>()
const canvas = ref<HTMLCanvasElement>()
const fmt = computed(() => formatById(props.format))
let token = 0

// Aperçu à l'écran : même dessin que l'image exportée (cardRender.ts), mais à la définition utile à l'écran
// (largeur affichée × densité de pixels) au lieu de 1080 px. L'image partagée est préparée à part, en pleine définition.
function previewScale(c: HTMLCanvasElement) {
  const cssWidth = c.clientWidth || 300
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  return Math.min(1, Math.max(0.5, (cssWidth * dpr) / fmt.value.width))
}

async function draw() {
  const c = canvas.value
  if (!c) return
  const mine = ++token
  await loadCardFonts()
  if (mine !== token || !canvas.value) return
  drawCard(c, { body: props.body, username: props.username, link: props.link }, props.theme, props.format, previewScale(c))
  emit('drawn')
}

onMounted(draw)
watch(() => [props.body, props.theme, props.format, props.username, props.link], draw)
</script>

<template>
  <!-- Le texte du message est lu par les lecteurs d'écran dans la page ([id].vue) : le canvas est purement visuel. -->
  <canvas
    ref="canvas" aria-hidden="true" class="card-canvas"
    :style="{ aspectRatio: `${fmt.width} / ${fmt.height}`, maxWidth: format === 'story' ? '300px' : '380px' }"
  />
</template>

<style scoped>
.card-canvas { width: 100%; height: auto; display: block; margin: 0 auto; border-radius: 22px; box-shadow: 0 14px 40px rgba(23, 20, 43, .22); }
</style>
