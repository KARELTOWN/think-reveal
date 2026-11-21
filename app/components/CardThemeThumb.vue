<script setup lang="ts">
import { drawThumb } from '~/utils/cardRender'
import { themeById } from '~/utils/cardThemes'

const props = defineProps<{ theme: string }>()
const canvas = ref<HTMLCanvasElement>()
onMounted(() => canvas.value && drawThumb(canvas.value, themeById(props.theme)))
</script>

<template>
  <canvas ref="canvas" width="90" height="120" aria-hidden="true" class="thumb" />
</template>

<style scoped>
.thumb { width: 100%; height: auto; aspect-ratio: 3 / 4; display: block; border-radius: 12px; }
</style>
