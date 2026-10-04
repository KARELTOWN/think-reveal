<script setup lang="ts">
withDefaults(defineProps<{ size?: number; slogan?: boolean; light?: boolean }>(), { size: 36, slogan: false, light: false })
</script>

<template>
  <div class="logo" :style="{ '--s': size + 'px' }">
    <svg class="mark" viewBox="0 0 64 64" role="img" aria-label="THR">
      <rect width="64" height="64" rx="18" :fill="light ? '#FFFFFF' : '#5B3DF5'" />
      <text x="32" y="40" text-anchor="middle" font-family="Bricolage Grotesque, Arial, sans-serif" font-weight="800" font-size="24" :fill="light ? '#5B3DF5' : '#FFFFFF'">THR</text>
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
