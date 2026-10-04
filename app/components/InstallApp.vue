<script setup lang="ts">
const { $pwa } = useNuxtApp()
const hidden = ref(false)
</script>

<template>
  <section v-if="$pwa?.showInstallPrompt && !$pwa?.isPWAInstalled && !hidden" class="install" aria-label="Installer l'application">
    <div class="stack" style="flex:1;gap:2px">
      <b class="d" style="font-size:16px">Installe ThinkReveal</b>
      <span class="muted" style="font-size:13px">Accède à tes messages en un tap, comme une vraie app.</span>
    </div>
    <button class="btn pri" style="width:auto;min-height:44px;padding:0 16px;font-size:14px" @click="$pwa?.install()">Installer</button>
    <button class="iconbtn" style="width:36px;height:36px" aria-label="Plus tard" @click="hidden = true">×</button>
  </section>
</template>

<style scoped>
.install { display: flex; align-items: center; gap: 10px; background: #fff; border: 1.5px solid var(--line-soft); border-radius: 18px; padding: 12px 12px 12px 16px; }
</style>
