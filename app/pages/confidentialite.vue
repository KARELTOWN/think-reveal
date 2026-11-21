<script setup lang="ts">
useSeoMeta({
  title: 'Politique de confidentialité',
  description: "Quelles données ThinkReveal collecte, pourquoi, combien de temps elles sont conservées, et comment exercer tes droits (accès, export, suppression).",
  robots: 'index, follow',
})
</script>

<template>
  <main class="screen legal">
    <NuxtLink to="/" class="back">← Accueil</NuxtLink>
    <h1>Politique de confidentialité</h1>
    <p class="muted">Dernière mise à jour : 21 novembre 2026.</p>
    <p>ThinkReveal te permet de recevoir des messages anonymes. Cette page explique, simplement, quelles données sont traitées et ce qu'on en fait.</p>

    <template v-if="$config.public.publisherName || $config.public.contactEmail">
      <h2>Qui est responsable ?</h2>
      <LegalIdentity />
    </template>

    <h2>Si tu reçois des messages (ton compte)</h2>
    <p>Pour créer ton lien, nous conservons :</p>
    <ul>
      <li>ton adresse email ;</li>
      <li>ton pseudo (la fin de ton lien) ;</li>
      <li>la date de création de ton compte ;</li>
      <li>les messages que tu reçois, avec leur date de réception et la date à laquelle tu les as lus ;</li>
      <li>la date du dernier email de notification qu'on t'a envoyé (pour regrouper les notifications).</li>
    </ul>
    <p>Il n'y a pas de mot de passe. Pour te connecter, tu reçois par email un code à 6 chiffres, valable 10 minutes. Nous ne conservons pas le code en clair : seule une empreinte hachée avec une clé secrète est enregistrée pour le vérifier. Le nombre d'essais est limité et un code ne peut servir qu'une fois.</p>
    <p>Une fois connecté·e, ta session repose sur un cookie sécurisé valable 7 jours ; ensuite il faut redemander un code. Ce cookie sert uniquement à te reconnaître. Nous n'utilisons ni cookie publicitaire, ni traceur d'audience.</p>

    <h2>Si tu envoies un message (expéditeur anonyme)</h2>
    <p>Tu n'as pas besoin de compte. Nous stockons le texte de ton message, associé au destinataire. Le destinataire ne voit jamais ton identité.</p>
    <p>Pour limiter le spam et permettre le blocage d'un expéditeur abusif, nous calculons une empreinte non réversible (HMAC) à partir de ton adresse IP (réduite à son préfixe /64 pour une adresse IPv6) et de ton navigateur. Cette empreinte est supprimée au bout de 24 heures. Exception : si le destinataire signale ton message, l'empreinte est conservée tant que ce message existe, afin que le blocage reste effectif.</p>
    <p>Le destinataire ne voit jamais cette empreinte, ni aucune autre information sur toi.</p>

    <h2>Signalement, blocage et limites</h2>
    <ul>
      <li>Quand un destinataire signale un message, l'expéditeur est bloqué pour ce destinataire uniquement : il ne peut plus lui écrire.</li>
      <li>Le nombre de messages qu'un même expéditeur peut envoyer est limité (actuellement 10 messages par période de 10 minutes).</li>
      <li>Une fois l'empreinte supprimée (après 24 heures), un message non signalé ne permet plus de bloquer son expéditeur.</li>
    </ul>

    <h2>Emails que nous envoyons</h2>
    <p>Nous t'envoyons les codes de connexion et, quand tu reçois des messages, une notification. Plusieurs messages rapprochés sont regroupés dans un seul email. Ces emails n'indiquent que le nombre de messages reçus, jamais leur contenu.</p>

    <h2>Services tiers</h2>
    <ul>
      <li><b>Google Fonts</b> : les polices du site sont chargées depuis les serveurs de Google, qui reçoivent donc ton adresse IP à cette occasion.</li>
      <li><b>Cloudflare Turnstile</b> : un contrôle anti-robot protège l'envoi d'un message et la demande d'un code de connexion. Cloudflare traite des données techniques sur ton navigateur pour distinguer un humain d'un robot.</li>
      <li><b>Hébergeur</b> : le site et la base de données sont hébergés chez un prestataire, qui traite les données pour notre compte.</li>
      <li><b>Service d'envoi d'emails</b> : il transmet les codes et les notifications à ta boîte mail.</li>
    </ul>

    <h2>Durées de conservation</h2>
    <ul>
      <li>Messages : jusqu'à ce que le destinataire les supprime, ou que son compte soit supprimé.</li>
      <li>Empreinte de l'expéditeur : 24 heures, sauf message signalé (tant que le message existe).</li>
      <li>Codes de connexion : valables 10 minutes.</li>
      <li>Compte (email, pseudo) : tant que tu ne l'as pas supprimé.</li>
      <li>Session : 7 jours.</li>
    </ul>

    <h2>Tes droits</h2>
    <p>Tu peux demander l'accès à tes données, leur rectification, leur export, la suppression de ton compte, et t'opposer à certains traitements. Dans l'espace « Mon lien », tu peux exporter tes données et supprimer ton compte, ce qui supprime aussi tous tes messages. Tu peux aussi supprimer un message à tout moment. Pour toute autre demande, écris-nous<template v-if="$config.public.contactEmail"> à <a :href="`mailto:${$config.public.contactEmail}`">{{ $config.public.contactEmail }}</a></template>. Si tu estimes que tes droits ne sont pas respectés, tu peux saisir l'autorité de protection des données de ton pays (en France, la CNIL).</p>
    <p>Un expéditeur anonyme n'a pas de compte et nous ne conservons pas de donnée directement identifiante : nous ne pourrons retrouver son message que s'il nous donne des éléments précis.</p>

    <h2>Sécurité</h2>
    <p>Les échanges avec le site sont chiffrés (HTTPS), les codes ne sont conservés que sous forme hachée et des limites de débit freinent les abus. Aucun système n'est parfaitement infaillible : nous faisons le nécessaire pour protéger tes données, sans pouvoir garantir une sécurité absolue.</p>

    <h2>Mineurs</h2>
    <p>ThinkReveal n'est pas destiné aux enfants. Si tu as moins de 15 ans, utilise-le avec l'accord d'un parent ou représentant légal. Si tu penses qu'un enfant nous a confié des données sans cet accord, contacte-nous pour les faire supprimer.</p>

    <h2>Modifications</h2>
    <p>Nous pouvons mettre cette politique à jour ; la date de dernière mise à jour figure en haut de la page. Voir aussi les <NuxtLink to="/conditions">conditions d'utilisation</NuxtLink>.</p>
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
