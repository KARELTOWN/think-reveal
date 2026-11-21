<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
useSeoMeta({ title: 'Messages reçus', robots: 'noindex' })
const { user } = useUserSession()
const { display, copied, copy } = useShareLink()
type Msg = { id: string; body: string; readAt: string | null; createdAt: string }
type Page = { items: Msg[]; nextCursor: string | null; unread: number }
const PAGE = 30
const { data, refresh } = await useFetch<Page>('/api/messages', { query: { limit: PAGE }, default: () => ({ items: [], nextCursor: null, unread: 0 }) })
const messages = ref<Msg[]>([])
const nextCursor = ref<string | null>(null)
const unread = ref(0)
const loadingMore = ref(false)
const loadError = ref(false)

// Applique la première page (initiale ou rafraîchie par le temps réel) sans perdre les pages déjà chargées.
function applyFirstPage(p: Page) {
  unread.value = p.unread
  if (!p.nextCursor) {
    // La page contient toute la boîte : on remplace (prend aussi en compte les suppressions).
    messages.value = p.items
    nextCursor.value = null
    return
  }
  const ids = new Set(p.items.map((m) => m.id))
  const oldest = p.items[p.items.length - 1]!.createdAt
  const older = messages.value.filter((m) => !ids.has(m.id) && m.createdAt < oldest)
  messages.value = [...p.items, ...older]
  if (!older.length) nextCursor.value = p.nextCursor
}
watch(data, (p) => p && applyFirstPage(p), { immediate: true })

// Ouvrir un message est instantané : la page de détail reçoit son texte d'ici (plus d'attente réseau) et son code
// est préchargé dès que la liste est affichée, au repos.
const { remember } = useKnownMessages()
watch(messages, (list) => remember(list), { immediate: true })
onMounted(() => {
  const preload = () => { preloadRouteComponents('/messages/00000000-0000-4000-8000-000000000000').catch(() => {}) }
  if (typeof requestIdleCallback === 'function') requestIdleCallback(preload, { timeout: 1500 })
  else setTimeout(preload, 300)
})

async function loadMore() {
  if (!nextCursor.value || loadingMore.value) return
  loadingMore.value = true
  loadError.value = false
  try {
    const p = await $fetch<Page>('/api/messages', { query: { limit: PAGE, before: nextCursor.value } })
    const ids = new Set(messages.value.map((m) => m.id))
    messages.value = [...messages.value, ...p.items.filter((m) => !ids.has(m.id))]
    nextCursor.value = p.nextCursor
  } catch {
    loadError.value = true
  } finally {
    loadingMore.value = false
  }
}

useRealtime({ onMessage: refresh, onReconnect: refresh })
const filter = ref<'all' | 'unread'>('all')
useHead(() => ({ title: unread.value ? `(${unread.value}) Messages reçus` : 'Messages reçus' }))
const shown = computed(() => (filter.value === 'unread' ? messages.value.filter((m) => !m.readAt) : messages.value))
</script>

<template>
  <main class="screen" style="gap:16px;padding-top:28px">
    <div style="display:flex;align-items:center;justify-content:space-between">
      <h1 style="margin:0;font-size:32px;font-weight:800">Messages</h1>
      <span class="muted" style="font-size:14px;font-weight:700">@{{ user?.username }}</span>
    </div>
    <InstallApp />
    <section class="linkcard" aria-label="Ton lien">
      <span style="font-size:13px;font-weight:700;opacity:.85">Ton lien pour recevoir des messages</span>
      <div class="pill">{{ display }}</div>
      <div style="display:flex;gap:10px">
        <button class="btn sun" style="min-height:48px;font-size:15px" @click="copy">{{ copied ? 'Lien copié ✓' : 'Copier le lien' }}</button>
        <NuxtLink to="/lien" class="share" aria-label="Partager mon lien"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" /></svg></NuxtLink>
      </div>
    </section>
    <div style="display:flex;gap:8px">
      <button class="chip" :class="{ on: filter === 'all' }" @click="filter = 'all'">Tous{{ nextCursor ? '' : ' · ' + messages.length }}</button>
      <button class="chip" :class="{ on: filter === 'unread' }" @click="filter = 'unread'">Non lus · {{ unread }}</button>
    </div>
    <ul style="list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px">
      <li v-for="m in shown" :key="m.id">
        <NuxtLink :to="`/messages/${m.id}`" class="msg">
          <span class="dot" :style="{ visibility: m.readAt ? 'hidden' : 'visible' }" />
          <span class="stack" style="gap:6px;flex:1">
            <span style="font-size:15px;line-height:1.35;color:var(--ink)" :style="{ fontWeight: m.readAt ? 400 : 700 }">{{ m.body }}</span>
            <span class="muted" style="font-size:13px">{{ timeAgo(m.createdAt) }}</span>
          </span>
        </NuxtLink>
      </li>
    </ul>
    <button v-if="nextCursor" class="btn" style="min-height:48px;font-size:15px" :disabled="loadingMore" @click="loadMore">{{ loadingMore ? 'Chargement…' : 'Charger plus' }}</button>
    <p v-if="loadError" class="muted" role="alert" style="text-align:center;margin:0">Impossible de charger la suite, réessaie.</p>
    <div v-if="!shown.length && !nextCursor" class="empty">
      <b class="d" style="font-size:20px">Aucun message pour l'instant</b>
      <span class="muted">Partage ton lien en story ou dans ta bio : les premiers messages arrivent vite.</span>
    </div>
    <div style="flex:1" />
    <AppTabs />
  </main>
</template>

<style scoped>
.linkcard { background: var(--brand); border-radius: 22px; padding: 18px; display: flex; flex-direction: column; gap: 12px; color: #fff; }
.pill { background: rgba(255,255,255,.16); border-radius: 12px; padding: 0 14px; min-height: 44px; display: flex; align-items: center; font-weight: 700; overflow-wrap: anywhere; font-size: clamp(14px, 4.4vw, 18px); }
.share { width: 48px; height: 48px; border-radius: 14px; background: rgba(255,255,255,.16); display: flex; align-items: center; justify-content: center; flex: none; }
.chip { min-height: 44px; padding: 0 18px; border-radius: 999px; border: 1.5px solid var(--line); background: #fff; color: var(--ink); font: 700 14px 'DM Sans', sans-serif; cursor: pointer; }
.chip.on { background: var(--ink); color: #fff; border-color: var(--ink); }
.msg { overflow-wrap: anywhere; min-width: 0; display: flex; gap: 12px; align-items: flex-start; background: #fff; border: 1.5px solid var(--line-soft); border-radius: 18px; padding: 14px 16px; }
.dot { width: 10px; height: 10px; border-radius: 50%; background: var(--brand); margin-top: 7px; flex: none; }
.empty { display: flex; flex-direction: column; gap: 6px; text-align: center; padding: 28px 12px; background: #fff; border: 1.5px dashed var(--line); border-radius: 18px; }
</style>
