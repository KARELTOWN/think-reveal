<script setup lang="ts">
import { drawCard, loadCardFonts } from '~/utils/cardRender'
import { formatById, type CardFormatId } from '~/utils/cardThemes'

const props = defineProps<{ body: string; username: string; link: string; theme: string; format: CardFormatId }>()
const canvas = ref<HTMLCanvasElement>()
const fmt = computed(() => formatById(props.format))
let token = 0

// L'aperçu à l'écran et l'image exportée sont le même canvas : ce que tu vois est ce que tu partages.
async function draw() {
  const c = canvas.value
  if (!c) return
  const mine = ++token
  await loadCardFonts()
  if (mine !== token) return
  drawCard(c, { body: props.body, username: props.username, link: props.link }, props.theme, props.format)
}

function toBlob(): Promise<Blob> {
  return new Promise((res, rej) => {
    try {
      canvas.value!.toBlob((b) => (b ? res(b) : rej(new Error('export'))), 'image/png')
    } catch (e) { rej(e) }
  })
}
defineExpose({ toBlob, canvas })
onMounted(draw)
watch(() => [props.body, props.theme, props.format, props.username, props.link], draw)
</script>

<template>
  <!-- Le texte du message est lu par les lecteurs d'écran dans la page ([id].vue) : le canvas est purement visuel. -->
  <canvas
    ref="canvas" :width="fmt.width" :height="fmt.height" aria-hidden="true" class="card-canvas"
    :style="{ aspectRatio: `${fmt.width} / ${fmt.height}`, maxWidth: format === 'story' ? '300px' : '380px' }"
  />
</template>

<style scoped>
.card-canvas { width: 100%; height: auto; display: block; margin: 0 auto; border-radius: 22px; box-shadow: 0 14px 40px rgba(23, 20, 43, .22); }
</style>
