<script setup lang="ts">
useSeoMeta({ title: 'Choisis ton lien', robots: 'noindex' })
const { loggedIn, user, fetch: refreshSession } = useUserSession()
if (!loggedIn.value) await navigateTo('/')
else if (user.value?.username) await navigateTo('/messages')
const config = useRuntimeConfig()
const host = config.public.siteUrl.replace(/^https?:\/\//, '')
const username = ref('')
const error = ref('')
const loading = ref(false)
async function submit() {
  error.value = ''
  loading.value = true
  try {
    await $fetch('/api/auth/username', { method: 'POST', body: { username: username.value } })
    await refreshSession()
    await navigateTo('/messages')
  } catch (e: any) {
    error.value = e?.data?.statusMessage || 'Pseudo indisponible.'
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
      <p class="muted" style="margin:0;font-size:16px;line-height:1.45">C'est ce que tes amis verront. Tu pourras le changer plus tard.</p>
    </div>
    <form class="stack" style="gap:16px" @submit.prevent="submit">
      <div>
        <label class="lb" for="user">Nom d'utilisateur</label>
        <input id="user" v-model="username" class="in" placeholder="pseudo" autocomplete="username" required>
        <div class="muted" style="margin-top:8px;font-size:14px">Ton lien : {{ host }}/<b style="color:var(--brand-ink)">{{ username || 'pseudo' }}</b></div>
      </div>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
      <button class="btn pri" type="submit" :disabled="loading">Obtenir mon lien</button>
    </form>
  </main>
</template>
