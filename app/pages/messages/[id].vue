<script setup lang="ts">
import { APP_ONLY_NETWORKS, SHARE_NETWORKS } from '~/composables/useCardShare'
import { CARD_FORMATS, CARD_THEMES, DEFAULT_THEME_ID, formatById, themeById, type CardFormatId } from '~/utils/cardThemes'

definePageMeta({ middleware: 'auth' })
useSeoMeta({ title: 'Partager ce message', robots: 'noindex' })
const id = String(useRoute().params.id)
const { user } = useUserSession()
const { url, display } = useShareLink()

// La page s'ouvre tout de suite : le message vient d'abord de la liste (déjà chargée), puis la réponse du serveur
// (lazy : la navigation n'attend pas le réseau) le confirme en arrière-plan. Sans la liste (lien direct), le serveur
// rend la page complète ; seul un changement de page sans liste montre un squelette le temps de la requête.
const { lookup, markRead, forget } = useKnownMessages()
const hint = lookup(id)
const { data: fetched, error: fetchError } = await useFetch<KnownMessage>(`/api/messages/${id}`, { lazy: true })
const message = computed(() => fetched.value ?? hint ?? null)
function notFound() { return createError({ statusCode: 404, statusMessage: 'Message introuvable', fatal: true }) }
if (!message.value && fetchError.value) throw notFound()
watch(fetchError, (e) => { if (e && (!message.value || e.statusCode === 404)) { forget(id); showError(notFound()) } })

// Message déjà lu avant cette ouverture : la carte se révèle toute seule. Connu au premier affichage du message ;
// le passage en « lu » part en arrière-plan, sans retarder l'affichage.
const wasRead = ref<boolean | null>(null)
watch(message, (m) => {
  if (!m || wasRead.value !== null) return
  wasRead.value = !!m.readAt
  if (import.meta.client && !m.readAt) {
    markRead(id)
    $fetch(`/api/messages/${id}`, { method: 'PATCH' }).catch(() => {})
  }
}, { immediate: true })

// ---- Thème et format (mémorisés dans le navigateur)
const THEME_KEY = 'thr:card-theme'
const FORMAT_KEY = 'thr:card-format'
const themeId = ref(DEFAULT_THEME_ID)
const formatId = ref<CardFormatId>('story')
const theme = computed(() => themeById(themeId.value))
function remember(key: string, value: string) {
  try { localStorage.setItem(key, value) } catch { /* navigation privée, stockage bloqué */ }
}
function pickTheme(t: string) { themeId.value = t; remember(THEME_KEY, t) }
function pickFormat(f: CardFormatId) { formatId.value = f; remember(FORMAT_KEY, f) }

// ---- Carte et partage
const fileName = computed(() => `thinkreveal-${id.slice(0, 8)}-${formatId.value}.png`)

// ---- Révélation (écran seulement : jamais dans l'image exportée)
const phase = ref<'sealed' | 'opening' | 'open'>('sealed')

// L'image est préparée au repos (dès que le message est connu, sauf pendant l'animation de révélation) puis
// gardée en cache : au clic, « Partager » n'a plus rien à calculer.
const exporter = useCardExport(
  () => ({ theme: themeId.value, format: formatId.value, body: message.value?.body ?? '', username: user.value?.username ?? '', link: display.value }),
  computed(() => !!message.value && phase.value !== 'opening'),
)
const { canShareFiles, ready, busy, status, statusKind, share, shareTo, shareFile, download, copyImage } = useCardShare(
  { peek: exporter.peek, request: exporter.request, ready: exporter.ready },
  { fileName, link: url },
)
const confetti = ref<{ x: number; y: number; r: number; c: string; d: number; w: number }[]>([])
const shareBtn = ref<HTMLButtonElement>()
let timers: ReturnType<typeof setTimeout>[] = []
function reveal(byUser = false) {
  if (phase.value !== 'sealed') return
  let still = false
  try { still = window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { /* */ }
  if (still) { phase.value = 'open'; return }
  const palette = ['#FFD84D', '#5B3DF5', '#FFFFFF', '#FF6B4A', '#2CC9A0']
  confetti.value = Array.from({ length: 26 }, (_, i) => {
    const a = (i / 26) * Math.PI * 2 + Math.random() * 0.5
    const dist = 90 + Math.random() * 130
    return { x: Math.cos(a) * dist, y: Math.sin(a) * dist - 40, r: Math.round(Math.random() * 540 - 270), c: palette[i % palette.length]!, d: Math.round(Math.random() * 160), w: 6 + Math.round(Math.random() * 6) }
  })
  phase.value = 'opening'
  timers.push(setTimeout(() => { phase.value = 'open'; confetti.value = []; if (byUser) nextTick(() => shareBtn.value?.focus({ preventScroll: true })) }, 1100))
}
onMounted(() => {
  try {
    themeId.value = themeById(localStorage.getItem(THEME_KEY)).id
    formatId.value = formatById(localStorage.getItem(FORMAT_KEY)).id
  } catch { /* valeurs par défaut */ }
  let still = false
  try { still = window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { /* */ }
  if (still) phase.value = 'open'
  else if (wasRead.value) timers.push(setTimeout(() => reveal(), 600))
})
// Message connu après l'affichage (squelette puis réponse du serveur) : même révélation automatique s'il était déjà lu.
watch(wasRead, (v) => { if (v && phase.value === 'sealed' && timers.length === 0 && import.meta.client) timers.push(setTimeout(() => reveal(), 600)) })
onBeforeUnmount(() => timers.forEach(clearTimeout))

const { confirm, toast } = useConfirm()
async function remove() {
  if (!await confirm({ title: 'Supprimer ce message ?', text: 'Il disparaîtra définitivement de ta boîte.', icon: 'warning', confirmText: 'Supprimer', danger: true })) return
  await $fetch(`/api/messages/${id}`, { method: 'DELETE' })
  forget(id)
  await navigateTo('/messages')
  toast('Message supprimé')
}
async function report() {
  if (!await confirm({ title: 'Signaler ce message ?', text: "L'expéditeur ne pourra plus t'écrire.", icon: 'warning', confirmText: 'Signaler', danger: true })) return
  const res = await $fetch<{ blocked: boolean }>(`/api/messages/${id}/report`, { method: 'POST' })
  if (res.blocked) toast("Message signalé. L'expéditeur ne peut plus t'écrire.")
  else toast("Message signalé. Trop ancien (plus de 24 h) pour bloquer l'expéditeur.", 'info')
}
</script>

<template>
  <main class="screen" style="gap:16px;padding-top:24px">
    <div style="display:flex;align-items:center;justify-content:space-between">
      <NuxtLink to="/messages" class="iconbtn" aria-label="Retour"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#17142B" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7" /></svg></NuxtLink>
      <h1 class="d" style="font-size:18px;font-weight:800;margin:0">Partager ce message</h1>
      <span style="width:44px" />
    </div>

    <!-- Le texte du message reste disponible pour les lecteurs d'écran, même quand la carte est scellée. -->
    <p v-if="message" class="sr-only">Message anonyme reçu : {{ message.body }}</p>

    <div class="stage" :class="phase" :style="{ maxWidth: formatId === 'story' ? '300px' : '380px' }" :aria-busy="!message">
      <div v-if="!message" class="skeleton" role="status"><span class="sr-only">Chargement du message…</span></div>
      <ClientOnly v-else>
        <div class="cardwrap">
          <MessageCard :body="message.body" :username="user!.username!" :link="display" :theme="themeId" :format="formatId" />
        </div>
        <button v-if="phase !== 'open'" class="seal" :class="{ going: phase === 'opening' }" type="button" aria-label="Message scellé : touche pour révéler" :disabled="phase === 'opening'" @click="reveal(true)">
          <span class="seal-icon"><Icon name="lucide:mail" size="34" aria-hidden="true" /></span>
          <span class="seal-title d">Message scellé</span>
          <span class="seal-cta">Touche pour révéler</span>
        </button>
        <div v-if="confetti.length" class="burst" aria-hidden="true">
          <span class="flash" />
          <i v-for="(p, i) in confetti" :key="i" :style="{ '--x': p.x + 'px', '--y': p.y + 'px', '--r': p.r + 'deg', '--d': p.d + 'ms', '--w': p.w + 'px', background: p.c }" />
        </div>
      </ClientOnly>
    </div>

    <section aria-labelledby="fmt-h" class="stack" style="gap:8px">
      <h2 id="fmt-h" class="sect"><Icon name="lucide:image" size="18" aria-hidden="true" />Format</h2>
      <div class="seg" role="radiogroup" aria-labelledby="fmt-h">
        <button v-for="f in CARD_FORMATS" :key="f.id" type="button" role="radio" class="segbtn" :class="{ on: formatId === f.id }" :aria-checked="formatId === f.id" @click="pickFormat(f.id)">
          <b>{{ f.label }}</b><span>{{ f.hint }}</span>
        </button>
      </div>
    </section>

    <section aria-labelledby="theme-h" class="stack" style="gap:8px">
      <h2 id="theme-h" class="sect"><Icon name="lucide:palette" size="18" aria-hidden="true" />Thème : {{ theme.name }}</h2>
      <div class="themes" role="radiogroup" aria-labelledby="theme-h">
        <button v-for="t in CARD_THEMES" :key="t.id" type="button" role="radio" class="tbtn" :class="{ on: themeId === t.id }" :aria-checked="themeId === t.id" :aria-label="`Thème ${t.name}`" @click="pickTheme(t.id)">
          <CardThemeThumb :theme="t.id" />
          <span>{{ t.name }}</span>
        </button>
      </div>
    </section>

    <p v-if="status" :class="statusKind === 'error' ? 'err' : 'muted'" role="status" style="margin:0;text-align:center;font-weight:700">{{ status }}</p>

    <button ref="shareBtn" class="btn pri" :disabled="busy" :aria-busy="!ready" @click="share"><Icon name="lucide:share-2" size="22" aria-hidden="true" />{{ ready ? 'Partager' : "Préparation de l'image…" }}</button>
    <p class="muted hint">
      <template v-if="canShareFiles">Ouvre la feuille de partage de ton appareil : choisis WhatsApp, Instagram (story), Snapchat, Telegram… l'image est déjà jointe.</template>
      <template v-else>Ton navigateur n'ouvre pas la feuille de partage avec une image. « Partager » copie l'image : colle-la ensuite dans l'app de ton choix.</template>
    </p>

    <div class="nets" role="group" aria-label="Partager sur un réseau">
      <button v-for="n in SHARE_NETWORKS" :key="n.id" type="button" class="btn sec net" :disabled="busy" :aria-label="`Partager sur ${n.name}`" @click="shareTo(n.id)">
        <Icon :name="n.icon" size="22" aria-hidden="true" />{{ n.name }}
      </button>
      <template v-if="canShareFiles">
        <button v-for="n in APP_ONLY_NETWORKS" :key="n.id" type="button" class="btn sec net" :disabled="busy" :aria-label="`Partager sur ${n.name} via la feuille de partage`" @click="shareFile">
          <Icon :name="n.icon" size="22" aria-hidden="true" />{{ n.name }}
        </button>
      </template>
    </div>
    <p class="muted hint">
      WhatsApp, Telegram, X et Facebook : l'image est copiée, puis l'app s'ouvre directement avec ton lien ; colle l'image dans la conversation ou le post.<template v-if="canShareFiles"> Instagram, Snapchat et TikTok passent par la feuille de partage de ton appareil.</template><template v-else> Instagram, Snapchat et TikTok n'ont pas de lien web : ouvre l'app sur ton téléphone pour publier en story.</template>
    </p>

    <div style="display:flex;gap:10px">
      <button type="button" class="btn sec" style="min-height:48px;font-size:15px" :disabled="busy" @click="copyImage()"><Icon name="lucide:copy" size="20" aria-hidden="true" />Copier l'image</button>
      <button type="button" class="btn sec" style="min-height:48px;font-size:15px" :disabled="busy" @click="download"><Icon name="lucide:download" size="20" aria-hidden="true" />Télécharger</button>
    </div>

    <div style="flex:1" />
    <div style="display:flex;gap:10px">
      <button class="btn sec" style="min-height:48px;font-size:14px" @click="remove"><Icon name="lucide:trash-2" size="18" aria-hidden="true" />Supprimer</button>
      <button class="btn sec" style="min-height:48px;font-size:14px" @click="report"><Icon name="lucide:flag" size="18" aria-hidden="true" />Signaler</button>
    </div>
  </main>
</template>

<style scoped>
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
.sect { margin: 0; font: 800 15px 'Bricolage Grotesque', 'DM Sans', sans-serif; display: flex; align-items: center; gap: 8px; }
.hint { margin: -6px 0 0; font-size: 13px; line-height: 1.4; text-align: center; overflow-wrap: anywhere; }

.stage { position: relative; width: 100%; margin: 0 auto; border-radius: 22px; min-height: 120px; }
.skeleton { width: 100%; aspect-ratio: 9 / 16; border-radius: 22px; background: linear-gradient(110deg, var(--line-soft) 30%, #fff 50%, var(--line-soft) 70%) 0 0 / 200% 100%; animation: shimmer 1.4s linear infinite; }
@keyframes shimmer { to { background-position: -200% 0; } }
.cardwrap { transition: transform .8s cubic-bezier(.2, .8, .2, 1); }
.stage.sealed .cardwrap { transform: scale(.94); }
.stage.opening .cardwrap, .stage.open .cardwrap { transform: scale(1); }
.seal {
  position: absolute; inset: 0; border: 0; border-radius: 22px; cursor: pointer; color: #fff; padding: 16px;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; text-align: center;
  background: linear-gradient(160deg, rgba(91, 61, 245, .86), rgba(23, 20, 43, .9));
  -webkit-backdrop-filter: blur(26px); backdrop-filter: blur(26px);
  transition: opacity .8s ease, backdrop-filter .8s ease, -webkit-backdrop-filter .8s ease, transform .8s ease;
}
.seal:focus-visible { outline: 4px solid var(--sun); outline-offset: -8px; }
.seal.going { opacity: 0; transform: scale(1.06); -webkit-backdrop-filter: blur(0); backdrop-filter: blur(0); pointer-events: none; }
.seal-icon { width: 72px; height: 72px; border-radius: 50%; background: var(--sun); color: var(--ink); display: flex; align-items: center; justify-content: center; animation: pulse 1.8s ease-in-out infinite; }
.seal-title { font-size: 22px; font-weight: 800; }
.seal-cta { font-size: 15px; font-weight: 700; background: rgba(255, 255, 255, .18); border-radius: 999px; padding: 8px 16px; }
@keyframes pulse { 50% { transform: scale(1.08); } }

.burst { position: absolute; left: 50%; top: 50%; width: 0; height: 0; pointer-events: none; z-index: 2; }
.burst i { position: absolute; left: 0; top: 0; width: var(--w); height: calc(var(--w) * 1.6); border-radius: 2px; opacity: 0; animation: fly .95s cubic-bezier(.15, .7, .3, 1) var(--d) forwards; }
.flash { position: absolute; left: -160px; top: -160px; width: 320px; height: 320px; border-radius: 50%; background: radial-gradient(circle, rgba(255, 255, 255, .95), rgba(255, 216, 77, .45) 40%, transparent 70%); opacity: 0; animation: flash .8s ease-out forwards; }
@keyframes fly { 0% { opacity: 1; transform: translate(0, 0) rotate(0) scale(.6); } 70% { opacity: 1; } 100% { opacity: 0; transform: translate(var(--x), calc(var(--y) + 90px)) rotate(var(--r)) scale(1); } }
@keyframes flash { 0% { opacity: .95; transform: scale(.3); } 100% { opacity: 0; transform: scale(1.5); } }
@media (prefers-reduced-motion: reduce) {
  .cardwrap, .seal { transition: none; }
  .seal-icon, .skeleton { animation: none; }
  .burst { display: none; }
}

.seg { display: flex; gap: 8px; }
.segbtn { flex: 1; min-height: 52px; border-radius: 14px; border: 1.5px solid var(--line); background: #fff; color: var(--ink); cursor: pointer; display: flex; flex-direction: column; align-items: center; justify-content: center; font: 700 15px 'DM Sans', sans-serif; padding: 6px; }
.segbtn span { font-size: 12px; font-weight: 500; color: var(--muted); }
.segbtn.on { background: var(--ink); color: #fff; border-color: var(--ink); }
.segbtn.on span { color: #d9d4f0; }
.themes { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
@media (min-width: 400px) { .themes { grid-template-columns: repeat(6, 1fr); } }
.tbtn { border: 0; background: transparent; padding: 4px; border-radius: 16px; cursor: pointer; display: flex; flex-direction: column; gap: 4px; align-items: center; color: var(--ink); font: 700 11px 'DM Sans', sans-serif; min-width: 0; }
.tbtn span { overflow-wrap: anywhere; line-height: 1.15; text-align: center; }
.tbtn.on { box-shadow: 0 0 0 3px var(--brand); background: #fff; }
.nets { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
.net { min-height: 48px; font-size: 15px; }
</style>
