<script setup lang="ts">
const route = useRoute()
const { clear } = useUserSession()
const tabs = [
  { to: '/messages', label: 'Messages', d: 'M4 5h16v11H9l-5 4z' },
  { to: '/lien', label: 'Mon lien', d: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1' },
]
async function logout() {
  await $fetch('/api/auth/logout', { method: 'POST' })
  await clear()
  await navigateTo('/')
}
</script>

<template>
  <nav class="tabs" aria-label="Navigation">
    <NuxtLink v-for="t in tabs" :key="t.to" :to="t.to" class="tab" :class="{ on: route.path === t.to }">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path :d="t.d" /></svg>
      {{ t.label }}
    </NuxtLink>
    <button class="tab" @click="logout">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h9" /></svg>
      Déconnexion
    </button>
  </nav>
</template>

<style scoped>
.tabs { position: sticky; bottom: 0; display: flex; border-top: 1.5px solid var(--line-soft); background: #fff; padding: 6px 12px 14px; margin: 0 calc(-1 * var(--px)) calc(-1 * var(--pb)); }
.tab { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; flex: 1; min-height: 56px; font: 700 12px 'DM Sans', sans-serif; color: var(--muted); background: none; border: 0; cursor: pointer; }
.tab.on { color: var(--brand-ink); }
</style>
