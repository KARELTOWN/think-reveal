<script setup lang="ts">
import { drawThumb } from '~/utils/cardRender'
import { themeById } from '~/utils/cardThemes'
import { runWhenIdle } from '~/utils/idleQueue'

const props = defineProps<{ theme: string }>()
const canvas = ref<HTMLCanvasElement>()
const t = computed(() => themeById(props.theme))
// Couleur du thème visible tout de suite ; le vrai dessin arrive au repos, une vignette à la fois.
const placeholder = computed(() => `linear-gradient(160deg, ${t.value.bg.join(', ')})`)
let cancel: (() => void) | undefined
onMounted(() => {
  cancel = runWhenIdle(() => { if (canvas.value) drawThumb(canvas.value, t.value) })
})
onBeforeUnmount(() => cancel?.())
</script>

<template>
  <canvas ref="canvas" width="90" height="120" aria-hidden="true" class="thumb" :style="{ background: placeholder }" />
</template>

<style scoped>
.thumb { width: 100%; height: auto; aspect-ratio: 3 / 4; display: block; border-radius: 12px; }
</style>
