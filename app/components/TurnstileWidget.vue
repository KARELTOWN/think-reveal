<script setup lang="ts">
// Widget Cloudflare Turnstile (anti-bot). Rendu explicite, uniquement côté client (onMounted) : pas d'impact sur le SSR.
// Événements : success(token), expired, error. Méthode exposée : reset() (un jeton ne sert qu'une fois).
declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, any>) => string
      reset: (id?: string) => void
      remove: (id?: string) => void
    }
    __turnstileLoading?: Promise<void>
  }
}

const emit = defineEmits<{ success: [token: string], expired: [], error: [] }>()
const siteKey = useRuntimeConfig().public.turnstileSiteKey as string
const el = ref<HTMLElement>()
const failed = ref(false)
let widgetId: string | undefined

// Le script n'est chargé qu'une seule fois pour toute l'application.
function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve()
  if (!window.__turnstileLoading) {
    window.__turnstileLoading = new Promise<void>((resolve, reject) => {
      const s = document.createElement('script')
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      s.async = true
      s.defer = true
      s.onload = () => resolve()
      s.onerror = () => { window.__turnstileLoading = undefined; reject(new Error('turnstile')) }
      document.head.appendChild(s)
    })
  }
  return window.__turnstileLoading
}

onMounted(async () => {
  if (!siteKey) {
    // Sans clé de site : contournement uniquement en développement (le serveur ignore alors aussi la vérification).
    if (import.meta.dev) emit('success', 'dev-bypass')
    else { failed.value = true; emit('error') }
    return
  }
  try {
    await loadScript()
    if (!el.value || !window.turnstile) return
    widgetId = window.turnstile.render(el.value, {
      sitekey: siteKey,
      theme: 'auto',
      language: 'fr',
      callback: (token: string) => { failed.value = false; emit('success', token) },
      'expired-callback': () => emit('expired'),
      'error-callback': () => { failed.value = true; emit('error') },
    })
  } catch {
    failed.value = true
    emit('error')
  }
})

onBeforeUnmount(() => {
  if (widgetId) window.turnstile?.remove(widgetId)
})

function reset() {
  if (!siteKey) { if (import.meta.dev) emit('success', 'dev-bypass'); return }
  if (widgetId) window.turnstile?.reset(widgetId)
}
defineExpose({ reset })
</script>

<template>
  <div class="ts">
    <div ref="el" />
    <p v-if="failed" class="err" role="alert">Impossible de charger la vérification anti-robot. Recharge la page ou désactive ton bloqueur de contenu.</p>
  </div>
</template>

<style scoped>
.ts { display: flex; flex-direction: column; align-items: center; }
</style>
