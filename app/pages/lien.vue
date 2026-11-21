<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
useSeoMeta({ title: 'Mon lien', robots: 'noindex' })
const { user } = useUserSession()
const { url, display, copied, copy } = useShareLink()
const text = computed(() => `Envoie-moi un message anonyme : ${url.value}`)
const targets = computed(() => [
  { name: 'WhatsApp', icon: 'simple-icons:whatsapp', href: `https://wa.me/?text=${encodeURIComponent(text.value)}` },
  { name: 'Telegram', icon: 'simple-icons:telegram', href: `https://t.me/share/url?url=${encodeURIComponent(url.value)}&text=${encodeURIComponent('Envoie-moi un message anonyme')}` },
  { name: 'X', icon: 'simple-icons:x', href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(text.value)}` },
])
const canShare = ref(false)
onMounted(() => (canShare.value = !!navigator.share))
const share = () => navigator.share({ title: 'ThinkReveal', text: text.value, url: url.value }).catch(() => {})

// Désactivation temporaire du lien public.
const { data: linkState, refresh: refreshLink } = await useFetch('/api/account/link', { default: () => ({ disabled: false }) })
const accountError = ref('')
async function toggleLink() {
  accountError.value = ''
  try {
    await $fetch('/api/account/link', { method: 'PATCH', body: { disabled: !linkState.value.disabled } })
    await refreshLink()
  } catch (e: any) {
    accountError.value = e?.data?.statusMessage || 'Action impossible.'
  }
}

// Suppression du compte (RGPD), avec confirmation.
const { clear } = useUserSession()
const { confirm } = useConfirm()
async function deleteAccount() {
  accountError.value = ''
  const ok = await confirm({
    title: 'Supprimer ton compte ?',
    text: 'Ton compte, tous tes messages et ton lien seront supprimés définitivement. Cette action est irréversible : tu ne pourras rien récupérer.',
    icon: 'warning',
    confirmText: 'Supprimer définitivement',
    danger: true,
  })
  if (!ok) return
  try {
    await $fetch('/api/account', { method: 'DELETE' })
    await clear()
    await navigateTo('/')
  } catch (e: any) {
    accountError.value = e?.data?.statusMessage || 'Suppression impossible.'
  }
}

// Déconnexion de tous les appareils (révocation des sessions).
const revoking = ref(false)
async function logoutAll() {
  const ok = await confirm({
    title: 'Te déconnecter partout ?',
    text: 'Tous tes appareils seront déconnectés, y compris celui-ci. Tu devras redemander un code pour te reconnecter.',
    icon: 'question',
    confirmText: 'Me déconnecter partout',
  })
  if (!ok) return
  revoking.value = true
  try {
    await $fetch('/api/auth/logout-all', { method: 'POST' })
  } catch {
    // Session déjà expirée : le résultat est le même, on retourne à l'accueil.
  }
  await clear()
  await navigateTo('/')
}
</script>

<template>
  <main class="screen" style="gap:20px;padding-top:28px">
    <h1 style="margin:0;font-size:32px;font-weight:800">Mon lien</h1>
    <p class="muted" style="margin:0;font-size:16px;line-height:1.45">Partage-le dans ta bio ou en story. Chaque personne qui l'ouvre peut t'écrire sans que tu saches qui c'est.</p>
    <section class="card">
      <div style="display:flex;align-items:center;gap:12px">
        <div class="av">{{ user?.username?.[0]?.toUpperCase() }}</div>
        <div class="stack"><b class="d" style="font-size:20px">@{{ user?.username }}</b><span style="font-size:13px;opacity:.85">Envoie-moi un message anonyme</span></div>
      </div>
      <div class="pill">{{ display }}</div>
      <button class="btn sun" @click="copy"><Icon :name="copied ? 'lucide:check' : 'lucide:copy'" size="20" aria-hidden="true" />{{ copied ? 'Lien copié' : 'Copier le lien' }}</button>
    </section>
    <div v-if="copied" class="toast" role="status">Lien copié dans le presse-papiers</div>
    <div class="stack" style="gap:12px">
      <span class="muted" style="font-size:13px;font-weight:700">Partager sur</span>
      <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:10px">
        <a v-for="t in targets" :key="t.name" :href="t.href" target="_blank" rel="noopener" class="btn sec share" :aria-label="`Partager sur ${t.name}`"><Icon :name="t.icon" size="22" aria-hidden="true" />{{ t.name }}</a>
        <button v-if="canShare" class="btn sec share" aria-label="Plus d'options de partage" @click="share"><Icon name="lucide:share-2" size="22" aria-hidden="true" />Plus…</button>
      </div>
    </div>
    <NuxtLink :to="`/${user?.username}`" class="btn sec">Voir ma page publique</NuxtLink>
    <section class="stack" style="gap:10px">
      <button class="btn sec" style="min-height:48px;font-size:14px" @click="toggleLink">{{ linkState.disabled ? 'Réactiver mon lien public' : 'Désactiver temporairement mon lien' }}</button>
      <a href="/api/account/export" download class="btn sec" style="min-height:48px;font-size:14px">Exporter mes données</a>
      <button class="btn sec" style="min-height:48px;font-size:14px;color:#c0262d" @click="deleteAccount">Supprimer mon compte</button>
      <p v-if="accountError" role="alert" style="margin:0;color:#c0262d;font-size:14px">{{ accountError }}</p>
      <span class="muted" style="font-size:13px;font-weight:700">Sécurité</span>
      <p class="muted" style="margin:0;font-size:14px;line-height:1.45">« Déconnexion » (menu du bas) ferme seulement la session de cet appareil. « Me déconnecter partout » ferme celle de tous tes appareils, y compris celui-ci.</p>
      <button class="btn sec" style="min-height:48px;font-size:14px" :disabled="revoking" @click="logoutAll">Me déconnecter partout</button>
    </section>
    <div style="flex:1" />
    <AppTabs />
  </main>
</template>

<style scoped>
.card { background: var(--brand); border-radius: 26px; padding: 24px 20px; display: flex; flex-direction: column; gap: 16px; color: #fff; }
.av { width: 48px; height: 48px; border-radius: 50%; background: var(--sun); color: var(--ink); display: flex; align-items: center; justify-content: center; font: 800 20px 'Bricolage Grotesque', sans-serif; }
.pill { background: rgba(255,255,255,.16); border-radius: 14px; padding: 0 16px; min-height: 52px; display: flex; align-items: center; font-size: 18px; font-weight: 700; overflow-wrap: anywhere; font-size: clamp(14px, 4.4vw, 18px); }
.share { min-height: 48px; font-size: 14px; }
.share:last-child:nth-child(odd) { grid-column: 1 / -1; }
.toast { background: var(--ink); color: #fff; border-radius: 14px; padding: 14px 16px; font-weight: 700; }
</style>
