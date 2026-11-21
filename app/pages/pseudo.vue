<script setup lang="ts">
useSeoMeta({ title: 'Choisis ton lien', robots: 'noindex' })
const { loggedIn, user, fetch: refreshSession } = useUserSession()
if (!loggedIn.value) await navigateTo('/')
else if (user.value?.username) await navigateTo('/messages')
const config = useRuntimeConfig()
const host = config.public.siteUrl.replace(/^https?:\/\//, '')
const username = ref('')
const serverError = ref('')
const loading = ref(false)
// Retire en direct un « @ » (ou des espaces) tapé au début : le lien n'en contient jamais.
watch(username, (v) => {
  const clean = stripLeadingAt(v)
  if (clean !== v) username.value = clean
  serverError.value = ''
})
const normalized = computed(() => normalizeUsername(username.value))
const liveError = computed(() => (normalized.value ? validateUsername(normalized.value) : null))
const error = computed(() => serverError.value || liveError.value || '')
const invalid = computed(() => !normalized.value || !!liveError.value)
async function submit() {
  if (invalid.value || loading.value) return
  serverError.value = ''
  loading.value = true
  try {
    await $fetch('/api/auth/username', { method: 'POST', body: { username: normalized.value } })
    await refreshSession()
    await navigateTo('/messages')
  } catch (e: any) {
    serverError.value = e?.data?.statusMessage || 'Pseudo indisponible.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="screen">
    <div style="width:72px;height:72px;border-radius:22px;background:var(--sun);display:flex;align-items:center;justify-content:center"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#17142B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></svg></div>
    <div class="stack" style="gap:8px">
      <h1 style="margin:0;font-size:34px;line-height:1.1;font-weight:800">Choisis ton lien.</h1>
      <p class="muted" style="margin:0;font-size:16px;line-height:1.45">C'est ce que tes amis verront. Tu pourras le changer une fois tous les 30 jours.</p>
    </div>
    <form class="stack" style="gap:16px" @submit.prevent="submit">
      <div>
        <label class="lb" for="user">Nom d'utilisateur</label>
        <input
          id="user" v-model="username" class="in" placeholder="pseudo" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="40" required
          :aria-invalid="error ? 'true' : 'false'" :aria-describedby="error ? 'user-help user-err' : 'user-help'"
        >
        <p id="user-help" class="muted" style="margin:8px 0 0;font-size:13px;line-height:1.4">{{ USERNAME_HELP }}</p>
        <p v-if="error" id="user-err" class="err" role="alert" style="margin-top:8px">{{ error }}</p>
        <div class="muted" style="margin-top:8px;font-size:14px;overflow-wrap:anywhere">Ton lien : {{ host }}/<b style="color:var(--brand-ink)">{{ normalized || 'pseudo' }}</b></div>
      </div>
      <button class="btn pri" type="submit" :disabled="loading || invalid">Obtenir mon lien</button>
    </form>
  </main>
</template>
