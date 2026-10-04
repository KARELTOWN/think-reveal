<script setup lang="ts">
// Un pseudo valide uniquement (3-20 : lettres, chiffres, _). Évite que /firebase-messaging-sw.js, /favicon.ico… soient pris pour un pseudo.
definePageMeta({ validate: (route) => /^[a-zA-Z0-9_]{3,20}$/.test(String(route.params.username)) })
const username = String(useRoute().params.username).toLowerCase()
useSeoMeta({ title: 'Message envoyé', robots: 'noindex' })
</script>

<template>
  <main class="screen" style="align-items:center;text-align:center;justify-content:center">
    <div style="width:96px;height:96px;border-radius:50%;background:var(--sun);display:flex;align-items:center;justify-content:center"><svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="#17142B" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></div>
    <h1 style="margin:0;font-size:36px;line-height:1.1;font-weight:800">Message envoyé !</h1>
    <p class="muted" style="margin:0;font-size:16px;line-height:1.45;max-width:300px">@{{ username }} le recevra dans sa boîte, sans savoir que c'est toi.</p>
    <section class="stack" style="width:100%;background:#fff;border:1.5px solid var(--line-soft);border-radius:22px;padding:20px;gap:14px;text-align:left">
      <b class="d" style="font-size:20px;line-height:1.2">Et toi, qu'est-ce qu'on pense de toi ?</b>
      <span class="muted" style="font-size:15px;line-height:1.4">Crée ton lien gratuit et reçois de vrais messages anonymes.</span>
      <NuxtLink to="/" class="btn pri">Créer mon lien</NuxtLink>
    </section>
    <NuxtLink :to="`/${username}`" class="btn sec">Envoyer un autre message</NuxtLink>
  </main>
</template>
