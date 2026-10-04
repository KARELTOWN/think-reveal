<script setup lang="ts">
useSeoMeta({
  title: 'Reçois de vrais messages anonymes',
  description: "ThinkReveal : partage ton lien, reçois de vrais messages anonymes et transforme-les en images à publier. Ce qu'ils pensent est révélé.",
})
const { loggedIn, user } = useUserSession()
if (loggedIn.value) await navigateTo(user.value?.username ? '/messages' : '/pseudo')

const email = useState('loginEmail', () => '')
const error = ref('')
const loading = ref(false)

async function submit() {
  error.value = ''
  loading.value = true
  try {
    await $fetch('/api/auth/request-code', { method: 'POST', body: { email: email.value } })
    await navigateTo('/verify')
  } catch (e: any) {
    error.value = e?.data?.statusMessage || 'Impossible d’envoyer le code.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="screen" style="gap:28px">
    <ThrLogo :size="40" slogan />
    <div class="stack" style="gap:8px">
      <h1 style="margin:0;font-size:36px;line-height:1.1;font-weight:800">Reçois de vrais messages anonymes.</h1>
      <p class="muted" style="margin:0;font-size:16px;line-height:1.45">Entre ton email, on t'envoie un code. Pas de mot de passe, pas de compte à créer.</p>
    </div>
    <form class="stack" style="gap:16px" @submit.prevent="submit">
      <div>
        <label class="lb" for="email">Ton email</label>
        <input id="email" v-model="email" class="in" type="email" placeholder="toi@email.com" autocomplete="email" required>
      </div>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
      <button class="btn pri" type="submit" :disabled="loading">{{ loading ? 'Envoi…' : 'Recevoir mon code' }}</button>
      <div class="muted" style="display:flex;align-items:center;gap:12px;font-size:13px"><span style="flex:1;height:1px;background:var(--line)" />ou<span style="flex:1;height:1px;background:var(--line)" /></div>
      <a class="btn sec" href="/auth/google"><GoogleIcon /> Continuer avec Google</a>
    </form>
    <div style="flex:1" />
    <p class="muted" style="margin:0;text-align:center;font-size:13px;line-height:1.45">
      En continuant, tu acceptes les conditions d'utilisation et tu t'engages à ne pas harceler les autres.
      <NuxtLink to="/blog" style="font-weight:700">Blog</NuxtLink>
    </p>
  </main>
</template>
