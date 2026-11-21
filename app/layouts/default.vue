<template>
  <slot />
  <footer class="site-footer">
    <NuxtLink to="/conditions">Conditions d'utilisation</NuxtLink>
    <NuxtLink to="/confidentialite">Politique de confidentialité</NuxtLink>
  </footer>
</template>

<style scoped>
.site-footer { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 20px; padding: 12px 16px calc(20px + env(safe-area-inset-bottom)); font-size: 13px; }
.site-footer a { color: var(--muted); text-decoration: underline; padding: 8px 0; }
</style>
