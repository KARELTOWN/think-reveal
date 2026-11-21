<script setup lang="ts">
useSeoMeta({ title: 'Code de vérification', robots: 'noindex' })
const email = useState('loginEmail', () => '')
if (!email.value) await navigateTo('/')

const digits = ref<string[]>(Array(6).fill(''))
const inputs = ref<HTMLInputElement[]>([])
const error = ref('')
const loading = ref(false)
const wait = ref(45)
const turnstileToken = ref('')
const widget = ref<{ reset: () => void }>()
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  inputs.value[0]?.focus()
  timer = setInterval(() => { if (wait.value > 0) wait.value-- }, 1000)
})
onBeforeUnmount(() => clearInterval(timer))

function onInput(i: number, e: Event) {
  const v = (e.target as HTMLInputElement).value.replace(/\D/g, '')
  if (v.length > 1) return fill(v)
  digits.value[i] = v
  if (v && i < 5) inputs.value[i + 1]?.focus()
  if (digits.value.every(Boolean)) submit()
}
function onKey(i: number, e: KeyboardEvent) {
  if (e.key === 'Backspace' && !digits.value[i] && i > 0) inputs.value[i - 1]?.focus()
}
function fill(v: string) {
  v.slice(0, 6).split('').forEach((c, i) => (digits.value[i] = c))
  inputs.value[Math.min(v.length, 5)]?.focus()
  if (digits.value.every(Boolean)) submit()
}
function onPaste(e: ClipboardEvent) {
  e.preventDefault()
  fill((e.clipboardData?.getData('text') || '').replace(/\D/g, ''))
}

const { fetch: refreshSession } = useUserSession()
async function submit() {
  if (loading.value) return
  error.value = ''
  loading.value = true
  try {
    const res = await $fetch<{ needsUsername: boolean }>('/api/auth/verify-code', { method: 'POST', body: { email: email.value, code: digits.value.join('') } })
    await refreshSession()
    await navigateTo(res.needsUsername ? '/pseudo' : '/messages')
  } catch (e: any) {
    error.value = e?.data?.statusMessage || 'Code invalide ou expiré.'
    digits.value = Array(6).fill('')
    inputs.value[0]?.focus()
  } finally {
    loading.value = false
  }
}
async function resend() {
  error.value = ''
  try {
    await $fetch('/api/auth/request-code', { method: 'POST', body: { email: email.value, turnstileToken: turnstileToken.value } })
    wait.value = 45
  } catch (e: any) {
    error.value = e?.data?.statusMessage || 'Impossible de renvoyer le code.'
  } finally {
    // Le jeton est consommé : un nouveau est nécessaire pour un prochain renvoi.
    turnstileToken.value = ''
    widget.value?.reset()
  }
}
</script>

<template>
  <main class="screen">
    <NuxtLink to="/" class="iconbtn" aria-label="Retour"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#17142B" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7" /></svg></NuxtLink>
    <div style="width:72px;height:72px;border-radius:22px;background:var(--brand);display:flex;align-items:center;justify-content:center"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M3.5 7.5l8.5 6 8.5-6" /></svg></div>
    <div class="stack" style="gap:8px">
      <h1 style="margin:0;font-size:34px;line-height:1.1;font-weight:800">Regarde tes emails.</h1>
      <p class="muted" style="margin:0;font-size:16px;line-height:1.45">On vient d'envoyer un code à 6 chiffres à <b style="color:var(--ink)">{{ email }}</b>. Il est valable 10 minutes.</p>
    </div>
    <div style="display:flex;gap:8px;justify-content:space-between" @paste="onPaste">
      <input
        v-for="(_, i) in digits" :key="i" :ref="(el) => { if (el) inputs[i] = el as HTMLInputElement }"
        :value="digits[i]" class="code" inputmode="numeric" autocomplete="one-time-code" :aria-label="`Chiffre ${i + 1}`"
        @input="onInput(i, $event)" @keydown="onKey(i, $event)"
      >
    </div>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
    <button class="btn pri" :disabled="loading || digits.some((d) => !d)" @click="submit">{{ loading ? 'Vérification…' : 'Valider le code' }}</button>
    <div class="muted stack" style="gap:12px;align-items:center;font-size:15px">
      <span>Tu n'as rien reçu ? Vérifie tes spams.</span>
      <TurnstileWidget ref="widget" @success="turnstileToken = $event" @expired="turnstileToken = ''" @error="turnstileToken = ''" />
      <button style="background:none;border:0;font:700 15px 'DM Sans',sans-serif;color:var(--brand-ink);min-height:44px;cursor:pointer" :disabled="wait > 0 || !turnstileToken" @click="resend">
        {{ wait > 0 ? `Renvoyer le code (0:${String(wait).padStart(2, '0')})` : 'Renvoyer le code' }}
      </button>
      <NuxtLink to="/" style="font-weight:700">Changer d'email</NuxtLink>
    </div>
  </main>
</template>

<style scoped>
.code { flex: 1; min-width: 0; max-width: 52px; height: 60px; border-radius: 14px; border: 1.5px solid var(--line); background: #fff; text-align: center; font: 700 26px 'Bricolage Grotesque', sans-serif; color: var(--ink); padding: 0; }
.code:focus { border: 2.5px solid var(--brand); outline: none; }
</style>
