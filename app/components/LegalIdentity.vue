<script setup lang="ts">
// Identité de l'éditeur et contact : lus depuis l'environnement, jamais inventés. Masqué si vide.
const { publisherName, contactEmail } = useRuntimeConfig().public
</script>

<template>
  <ul v-if="publisherName || contactEmail" class="legal-id">
    <li v-if="publisherName">Éditeur : {{ publisherName }}</li>
    <li v-if="contactEmail">Contact : <a :href="`mailto:${contactEmail}`">{{ contactEmail }}</a></li>
  </ul>
</template>

<style scoped>
.legal-id { margin: 0; padding-left: 20px; line-height: 1.6; }
</style>
