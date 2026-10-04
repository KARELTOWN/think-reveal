<script setup lang="ts">
const config = useRuntimeConfig()
const route = useRoute()
const site = config.public.siteUrl.replace(/\/$/, '')
useHead(() => ({ link: [{ rel: 'canonical', href: site + route.path }] }))
useSeoMeta({
  ogSiteName: 'ThinkReveal',
  ogType: 'website',
  ogLocale: 'fr_FR',
  ogImage: `${site}/og-image.png`,
  ogImageWidth: 1200,
  ogImageHeight: 630,
  ogImageAlt: "ThinkReveal : ce qu'ils pensent est révélé",
  twitterCard: 'summary_large_image',
  twitterImage: `${site}/og-image.png`,
})
</script>

<template>
  <NuxtPwaManifest />
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
