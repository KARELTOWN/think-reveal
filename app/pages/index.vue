<script setup lang="ts">
const faq = [
  { q: 'Les messages sont-ils vraiment envoyés par des personnes ?', a: "Oui. Sur ThinkReveal, chaque message est écrit par une vraie personne qui a ouvert ton lien. Rien n'est inventé." },
  { q: 'Puis-je savoir qui m\'a écrit ?', a: "Non, jamais. L'expéditeur reste anonyme : ThinkReveal n'affiche aucune information sur lui." },
  { q: 'Dois-je créer un compte avec un mot de passe ?', a: "Non. Tu entres ton email, tu reçois un code de vérification, et tu accèdes à ton lien et à tes messages." },
  { q: 'Puis-je publier un message reçu ?', a: "Oui, chaque message peut être téléchargé en image prête à publier sur tes réseaux." },
]
useSeoMeta({
  title: 'Reçois de vrais messages anonymes',
  description: "ThinkReveal : partage ton lien, reçois de vrais messages anonymes (pas de faux !) et transforme-les en images à publier. Ce qu'ils pensent est révélé.",
  ogTitle: "ThinkReveal : ce qu'ils pensent est révélé",
  ogDescription: 'Partage ton lien, reçois de vrais messages anonymes et publie-les en image.',
  robots: 'index, follow',
})
const site = useRuntimeConfig().public.siteUrl.replace(/\/$/, '')
useHead({
  script: [
    {
      type: 'application/ld+json',
      innerHTML: JSON.stringify({
        '@context': 'https://schema.org',
        '@graph': [
          { '@type': 'WebApplication', name: 'ThinkReveal', url: site, applicationCategory: 'SocialNetworkingApplication', operatingSystem: 'Web', inLanguage: 'fr', slogan: "Ce qu'ils pensent est révélé", offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' } },
          { '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
        ],
      }),
    },
  ],
})
const { loggedIn, user } = useUserSession()
if (loggedIn.value) await navigateTo(user.value?.username ? '/messages' : '/pseudo')

const email = useState('loginEmail', () => '')
const error = ref('')
const loading = ref(false)
const turnstileToken = ref('')
const widget = ref<{ reset: () => void }>()

async function submit() {
  error.value = ''
  loading.value = true
  try {
    await $fetch('/api/auth/request-code', { method: 'POST', body: { email: email.value, turnstileToken: turnstileToken.value } })
    await navigateTo('/verify')
  } catch (e: any) {
    error.value = e?.data?.statusMessage || 'Impossible d’envoyer le code.'
  } finally {
    loading.value = false
    // Un jeton ne sert qu'une fois : on en redemande un (succès ou erreur).
    turnstileToken.value = ''
    widget.value?.reset()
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
      <TurnstileWidget ref="widget" @success="turnstileToken = $event" @expired="turnstileToken = ''" @error="turnstileToken = ''" />
      <p v-if="error" class="err" role="alert">{{ error }}</p>
      <button class="btn pri" type="submit" :disabled="loading || !turnstileToken">{{ loading ? 'Envoi…' : 'Recevoir mon code' }}</button>
    </form>
    <div style="flex:1" />
    <p class="muted" style="margin:0;text-align:center;font-size:13px;line-height:1.45">
      En continuant, tu acceptes les <NuxtLink to="/conditions" class="legal-link">conditions d'utilisation</NuxtLink> et tu t'engages à ne pas harceler les autres.
      <br><NuxtLink to="/confidentialite" class="legal-link">Politique de confidentialité</NuxtLink>
    </p>
    <section class="stack" style="gap:20px;margin-top:8px" aria-labelledby="how">
      <h2 id="how" style="margin:0;font-size:24px;font-weight:800">Comment ça marche</h2>
      <ol class="muted" style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:8px;line-height:1.5">
        <li>Entre ton email et valide le code reçu.</li>
        <li>Partage ton lien en story ou dans ta bio.</li>
        <li>Lis les vrais messages et publie ceux que tu veux en image.</li>
      </ol>
    </section>
    <section class="stack" style="gap:12px" aria-labelledby="faq">
      <h2 id="faq" style="margin:0;font-size:24px;font-weight:800">Questions fréquentes</h2>
      <details v-for="f in faq" :key="f.q" class="faq">
        <summary>{{ f.q }}</summary>
        <p class="muted" style="margin:8px 0 0;line-height:1.5">{{ f.a }}</p>
      </details>
    </section>
  </main>
</template>

<style scoped>
.faq { background: #fff; border: 1.5px solid var(--line-soft); border-radius: 16px; padding: 14px 16px; }
.legal-link { color: var(--brand-ink); text-decoration: underline; display: inline-block; padding: 13px 6px; margin: -4px 0; }
.faq summary { font-weight: 700; cursor: pointer; min-height: 24px; }
</style>
