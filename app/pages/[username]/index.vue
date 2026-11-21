<script setup lang="ts">
// Un pseudo valide uniquement (3-20 : lettres, chiffres, _). Évite que /firebase-messaging-sw.js, /favicon.ico… soient pris pour un pseudo.
definePageMeta({ validate: (route) => /^[a-zA-Z0-9_]{3,20}$/.test(String(route.params.username)) })
const username = String(useRoute().params.username).toLowerCase()
const { data: owner, error: notFound } = await useFetch(`/api/public/${username}`)
if (notFound.value) throw createError({ statusCode: 404, statusMessage: 'Page introuvable', fatal: true })
useSeoMeta({
  title: `Envoie un message anonyme à @${username}`,
  description: `Écris un message anonyme à @${username} sur ThinkReveal. Ce qu'ils pensent est révélé.`,
  ogTitle: `Envoie un message anonyme à @${username} · ThinkReveal`,
  ogDescription: `ThinkReveal : ce qu'ils pensent est révélé. Écris un message anonyme à @${username}.`,
  twitterTitle: `Envoie un message anonyme à @${username} · ThinkReveal`,
  twitterDescription: `ThinkReveal : ce qu'ils pensent est révélé.`,
  robots: 'noindex, follow',
})
const body = ref('')
const error = ref('')
const loading = ref(false)
const turnstileToken = ref('')
const widget = ref<{ reset: () => void }>()
async function send() {
  if (loading.value) return // évite un double envoi (clics rapprochés)
  error.value = ''
  loading.value = true
  try {
    await $fetch(`/api/public/${username}`, { method: 'POST', body: { body: body.value, turnstileToken: turnstileToken.value } })
    await navigateTo(`/${username}/envoye`)
  } catch (e: any) {
    error.value = e?.data?.statusMessage || "Impossible d'envoyer le message."
  } finally {
    loading.value = false
    // Un jeton ne sert qu'une fois : on en redemande un (succès ou erreur).
    turnstileToken.value = ''
    widget.value?.reset()
  }
}
</script>

<template>
  <main class="pub">
    <div class="in-pub">
      <div class="stack" style="align-items:center;gap:10px;text-align:center">
        <div class="av">{{ username[0]?.toUpperCase() }}</div>
        <span class="d" style="font-size:22px;font-weight:800">@{{ owner?.username }}</span>
      </div>
      <div class="panel">
        <div class="head"><h1 style="margin:0;font-size:20px;font-weight:800;display:flex;align-items:center;gap:10px"><Icon name="lucide:message-circle-heart" size="24" aria-hidden="true" style="flex:none" />Envoie-moi un message anonyme</h1></div>
        <form class="stack" style="padding:16px 20px 20px;gap:12px" @submit.prevent="send">
          <label for="m" class="sr">Ton message</label>
          <textarea id="m" v-model="body" maxlength="500" placeholder="Écris ton message ici…" required />
          <div class="muted meta"><span class="anon"><Icon name="lucide:shield-check" size="18" aria-hidden="true" style="flex:none;color:var(--brand-ink)" /><span>Anonyme, @{{ owner?.username }} ne saura pas qui tu es.</span></span><span class="count" aria-live="off">{{ body.length }}&nbsp;/&nbsp;500</span></div>
          <TurnstileWidget ref="widget" @success="turnstileToken = $event" @expired="turnstileToken = ''" @error="turnstileToken = ''" />
          <p v-if="error" class="err errline" role="alert"><Icon name="lucide:circle-alert" size="18" aria-hidden="true" style="flex:none" /><span>{{ error }}</span></p>
          <button class="btn dark" type="submit" :disabled="loading || !body.trim() || !turnstileToken"><Icon :name="loading ? 'lucide:loader-circle' : 'lucide:send'" size="20" aria-hidden="true" :class="{ spin: loading }" />{{ loading ? 'Envoi…' : 'Envoyer' }}</button>
        </form>
      </div>
      <p style="margin:0;font-size:13px;line-height:1.45;text-align:center">Sois respectueux. Les messages de harcèlement ou de haine peuvent être signalés et leur auteur bloqué.</p>
      <div style="flex:1" />
      <NuxtLink to="/" class="cta">Reçois toi aussi des messages <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7" /></svg></NuxtLink>
    </div>
  </main>
</template>

<style scoped>
.pub { background: var(--brand); min-height: 100dvh; color: #fff; }
.in-pub { max-width: 480px; margin: 0 auto; min-height: 100dvh; padding: 44px 20px 24px; display: flex; flex-direction: column; gap: 20px; }
.av { width: 72px; height: 72px; border-radius: 50%; background: var(--sun); color: var(--ink); display: flex; align-items: center; justify-content: center; font: 800 30px 'Bricolage Grotesque', sans-serif; }
.panel { background: #fff; border-radius: 24px; overflow: hidden; color: var(--ink); }
.head { background: var(--sun); padding: 16px 20px; }
textarea { width: 100%; height: 170px; border: 0; resize: none; outline: 0; font: 500 18px/1.4 'DM Sans', sans-serif; color: var(--ink); padding: 0; }
.cta { background: rgba(255,255,255,.16); color: #fff; border-radius: 18px; min-height: 56px; padding: 0 18px; display: flex; align-items: center; justify-content: space-between; font-size: 15px; font-weight: 700; }
.meta { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; font-size: 13px; }
.anon { display: flex; align-items: flex-start; gap: 6px; line-height: 1.35; min-width: 0; }
.count { white-space: nowrap; flex: none; font-variant-numeric: tabular-nums; line-height: 1.35; }
.errline { display: flex; align-items: flex-start; gap: 6px; }
.spin { animation: thr-spin 1s linear infinite; }
@keyframes thr-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .spin { animation: none; } }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
</style>
