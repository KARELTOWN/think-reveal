<script setup lang="ts">
useSeoMeta({
  title: "Conditions d'utilisation",
  description: "Les règles de ThinkReveal : messages anonymes, interdiction du harcèlement, signalement et blocage, responsabilités de chacun.",
  robots: 'index, follow',
})
</script>

<template>
  <main class="screen legal">
    <NuxtLink to="/" class="back">← Accueil</NuxtLink>
    <h1>Conditions d'utilisation</h1>
    <p class="muted">Dernière mise à jour : 21 novembre 2026.</p>

    <h2>Le service</h2>
    <p>ThinkReveal permet de recevoir des messages anonymes via un lien personnel. Quiconque ouvre ce lien peut écrire au destinataire sans créer de compte. En utilisant le service, tu acceptes ces conditions.</p>
    <LegalIdentity />

    <h2>Ce qui est interdit</h2>
    <p>Quand tu écris un message, tu t'engages à ne pas harceler les autres. Sont interdits :</p>
    <ul>
      <li>le harcèlement et les insultes répétées ;</li>
      <li>les menaces ;</li>
      <li>l'incitation à la haine ou à la discrimination ;</li>
      <li>les contenus illégaux ;</li>
      <li>l'usurpation d'identité ;</li>
      <li>le spam, y compris l'envoi massif ou répété de messages ;</li>
      <li>la collecte automatisée de données ou d'adresses, et l'usage de robots.</li>
    </ul>

    <h2>Signalement et blocage</h2>
    <p>Si tu reçois un message abusif, tu peux le signaler. Son expéditeur est alors bloqué pour ton lien : il ne peut plus t'écrire. Tu peux aussi supprimer n'importe quel message reçu.</p>

    <h2>Suppression et suspension</h2>
    <p>Nous pouvons supprimer un message, suspendre un lien ou fermer un compte en cas d'abus ou de non-respect de ces conditions.</p>

    <h2>Responsabilité de chacun</h2>
    <p>Chaque expéditeur est responsable des messages qu'il envoie. Le destinataire est responsable de l'usage qu'il fait des messages reçus, notamment s'il les publie. ThinkReveal ne vérifie pas les messages avant leur réception.</p>

    <h2>L'anonymat n'est pas une impunité</h2>
    <p>Le destinataire ne voit jamais l'identité de l'expéditeur. Pour limiter les abus, nous conservons brièvement une empreinte technique non réversible (24 heures, ou tant que le message existe s'il a été signalé), décrite dans la <NuxtLink to="/confidentialite">politique de confidentialité</NuxtLink>. Nous pouvons répondre à une demande légale d'une autorité compétente, dans les limites des données que nous conservons réellement. Ces données ne sont pas une adresse IP en clair et peuvent ne plus exister au moment de la demande.</p>

    <h2>Disponibilité</h2>
    <p>Le service est fourni tel quel, sans garantie de disponibilité ni de continuité. Il peut être interrompu ou modifié à tout moment.</p>

    <h2>Modification des conditions</h2>
    <p>Nous pouvons modifier ces conditions ; la date de dernière mise à jour figure en haut de la page. Continuer à utiliser le service après une modification vaut acceptation.</p>

    <h2>Loi applicable et contact</h2>
    <p>Ces conditions sont régies par le droit français. En cas de litige, les tribunaux compétents sont ceux déterminés par la loi.<template v-if="$config.public.contactEmail"> Pour toute question ou signalement : <a :href="`mailto:${$config.public.contactEmail}`">{{ $config.public.contactEmail }}</a>.</template></p>
  </main>
</template>

<style scoped>
.legal { gap: 12px; line-height: 1.55; font-size: 16px; overflow-wrap: anywhere; }
.legal h1 { margin: 4px 0 0; font-size: 30px; line-height: 1.1; font-weight: 800; }
.legal h2 { margin: 16px 0 0; font-size: 21px; font-weight: 800; }
.legal p, .legal ul { margin: 0; }
.legal ul { padding-left: 20px; display: flex; flex-direction: column; gap: 6px; }
.legal a { text-decoration: underline; }
.back { font-weight: 700; font-size: 14px; }
</style>
