<script setup lang="ts">
withDefaults(defineProps<{ size?: number; slogan?: boolean; light?: boolean }>(), { size: 36, slogan: false, light: false })
</script>

<template>
  <div class="logo" :style="{ '--s': size + 'px' }">
    <svg class="mark" viewBox="0 0 64 64" role="img" aria-label="THR">
      <rect width="64" height="64" rx="18" :fill="light ? '#FFFFFF' : '#5B3DF5'" />
      <path d="M9.5 26H20.5M15 26V46M26 26V46M37 26V46M26 36H37M43 46V26H48.5a5 5 0 0 1 0 10H43M48.5 36L53.5 46" fill="none" :stroke="light ? '#5B3DF5' : '#FFFFFF'" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round" />
      <circle cx="52" cy="12" r="5" fill="#FFD84D" />
    </svg>
    <div v-if="slogan" class="txt" :class="{ light }">
      <span class="d name">ThinkReveal</span>
      <span class="slo">Ce qu'ils pensent est révélé</span>
    </div>
  </div>
</template>

<style scoped>
.logo { display: inline-flex; align-items: center; gap: 10px; }
.mark { width: var(--s); height: var(--s); flex: none; }
.txt { display: flex; flex-direction: column; line-height: 1.15; }
.name { font-size: 20px; font-weight: 800; }
.slo { font-size: 12px; color: var(--muted); }
.txt.light { color: #fff; }
.txt.light .slo { color: rgba(255, 255, 255, .85); }
</style>
