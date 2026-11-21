<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
useSeoMeta({ title: 'Partager ce message', robots: 'noindex' })
const id = String(useRoute().params.id)
const { user } = useUserSession()
const { url, display } = useShareLink()
const { data: message } = await useFetch(`/api/messages/${id}`)
if (!message.value) throw createError({ statusCode: 404, statusMessage: 'Message introuvable', fatal: true })
if (!message.value.readAt) $fetch(`/api/messages/${id}`, { method: 'PATCH' }).catch(() => {})

const colors = [
  { name: 'Violet', hex: '#5B3DF5' },
  { name: 'Encre', hex: '#17142B' },
  { name: 'Corail', hex: '#E8503A' },
  { name: 'Menthe', hex: '#0F8F6B' },
]
const color = ref(colors[0]!.hex)
const card = ref<{ toBlob: () => Promise<Blob> }>()
const status = ref('')

const fileName = `thinkreveal-${id.slice(0, 8)}.png`
async function exportBlob() {
  try {
    return await card.value!.toBlob()
  } catch {
    status.value = "Impossible de créer l'image, réessaie."
    return undefined
  }
}
async function download() {
  const blob = await exportBlob()
  if (!blob) return false
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = fileName
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  status.value = 'Image téléchargée'
  return true
}
const canShare = ref(false)
onMounted(() => (canShare.value = !!navigator.canShare))
async function publish() {
  const blob = await exportBlob()
  if (!blob) return
  const file = new File([blob], fileName, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text: `Envoie-moi un message anonyme : ${url.value}` }) } catch {}
  } else {
    if (await download()) status.value = 'Image téléchargée : publie-la depuis ta galerie'
  }
}
const { confirm, toast } = useConfirm()
async function remove() {
  if (!await confirm({ title: 'Supprimer ce message ?', text: 'Il disparaîtra définitivement de ta boîte.', icon: 'warning', confirmText: 'Supprimer', danger: true })) return
  await $fetch(`/api/messages/${id}`, { method: 'DELETE' })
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
      <span class="d" style="font-size:18px;font-weight:800">Partager ce message</span>
      <span style="width:44px" />
    </div>
    <div style="border-radius:26px;padding:24px 16px" :style="{ background: color }">
      <ClientOnly>
        <MessageCard ref="card" :body="message!.body" :username="user!.username!" :link="display" :color="color" />
      </ClientOnly>
    </div>
    <div style="display:flex;align-items:center;justify-content:space-between">
      <span class="muted" style="font-size:13px;font-weight:700">Couleur du fond</span>
      <div style="display:flex;gap:4px">
        <button
          v-for="c in colors" :key="c.hex" class="sw" :aria-label="c.name + (c.hex === color ? ', sélectionné' : '')" :aria-pressed="c.hex === color"
          :style="{ background: c.hex, boxShadow: c.hex === color ? '0 0 0 3px #F7F5FF,0 0 0 5px #17142B' : 'none' }" @click="color = c.hex"
        />
      </div>
    </div>
    <p v-if="status" class="muted" role="status" style="margin:0;text-align:center;font-weight:700">{{ status }}</p>
    <div style="flex:1" />
    <button class="btn pri" @click="download">Télécharger l'image</button>
    <button class="btn sec" @click="publish">Publier sur mes réseaux</button>
    <div style="display:flex;gap:10px">
      <button class="btn sec" style="min-height:48px;font-size:14px" @click="remove">Supprimer</button>
      <button class="btn sec" style="min-height:48px;font-size:14px" @click="report">Signaler</button>
    </div>
  </main>
</template>

<style scoped>
.sw { width: 44px; height: 44px; border-radius: 50%; border: 0; cursor: pointer; padding: 0; }
</style>
