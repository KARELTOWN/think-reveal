# ThinkReveal (THR)

> Ce qu'ils pensent est révélé.

Application de messages anonymes **réels** : tu partages ton lien, les gens t'écrivent sans que tu saches qui, et tu peux transformer chaque message en image à publier.

## Fonctionnalités

- Connexion **sans mot de passe** : email + code à 6 chiffres. Pseudo unique choisi à la première connexion.
- Lien personnel `/<pseudo>` + page publique d'envoi anonyme (limite anti-spam, 500 caractères).
- Boîte de réception : lus / non lus, suppression, signalement.
- Message → image 1080×1920 (4 couleurs de fond), téléchargement ou partage natif.
- Temps réel : la boîte de réception se met à jour toute seule (SSE + Redis pub/sub, sans texte de message dans le flux).
- Mail à chaque nouveau message anonyme (sans le contenu) + gabarit de mail commun.
- PWA installable, responsive (320 px → desktop), SEO (meta, Open Graph, JSON-LD, sitemap, robots).

## Stack

Nuxt 4 (Nitro = API intégrée, pas de backend séparé) · PostgreSQL + Drizzle · BullMQ (Redis) pour l'envoi des mails avec réessais · Mailpit en local · nuxt-auth-utils · @vite-pwa/nuxt.

## Lancer en local

```bash
cp .env.example .env
docker compose up -d            # postgres, redis, mailpit
npm install
npm run dev:all                 # app (http://localhost:3000) + worker d'envoi des mails
```

Ou séparément : `npm run dev` et, dans un 2e terminal, `npm run worker`. Le worker est indispensable : sans lui, aucun mail (donc aucun code de connexion) n'est envoyé.

- Mails de test : http://localhost:8025 (Mailpit)
- Les migrations sont appliquées automatiquement au démarrage tant que `AUTO_MIGRATE` n'est pas `false` (défaut en dev). Après un changement de `server/db/schema.ts` : `npm run db:generate`.
- **Production** : mettre `AUTO_MIGRATE=false` et lancer `npm run db:migrate` comme étape de déploiement dédiée, avant de démarrer l'app et le worker (même verrou consultatif : sûr si lancé en parallèle). Dans Docker : `docker compose run --rm <service-app> npm run db:migrate` (ou `node --import tsx scripts/migrate.ts`).
- Santé : `GET /api/health` (200 si Postgres et Redis répondent, 503 sinon).
- Journaux : lignes JSON (`level`, `time`, `msg`) via `server/utils/logger.ts` ; les erreurs 5xx non gérées sont journalisées.
- Tests : `npm test` (nécessite PostgreSQL et Redis via `DATABASE_URL` et `REDIS_URL`).
- Tout lancer en conteneurs : `docker compose --profile full up --build`.

## Je ne reçois pas les mails

Le `POST` répond 200 dès que le mail est mis dans la file : c'est le **worker** qui l'envoie.
1. Le worker tourne-t-il ? (`npm run worker`, il affiche `[mail] worker démarré` puis `[mail] envoyé`.)
2. Redis et Mailpit sont-ils démarrés ? (`docker compose ps`.) Les mails arrivent dans Mailpit : http://localhost:8025, pas dans une vraie boîte.
3. Notification de nouveau message : elle part après `NOTIFY_DELAY_MS` (10 s en dev avec `.env.example`, 5 min par défaut).
4. Le worker lit `.env` (`DATABASE_URL`, `SMTP_*`, `REDIS_URL`) : relance-le après toute modification.

## Confidentialité des expéditeurs et signalement

- Pour chaque message, seule une empreinte est gardée : `HMAC-SHA256(SENDER_HASH_SECRET, IP | navigateur)` (IPv6 réduite à son /64). Jamais l'IP en clair, jamais affichée ni envoyée au navigateur.
- Elle sert à limiter le spam (10 messages / 10 min) et à bloquer.
- **Suppression après 24 h**, sauf pour les messages signalés (tâche horaire du worker, avec un filet de sécurité côté app).
- **Signaler un message bloque son expéditeur** pour ce destinataire : il reçoit une erreur 403 s'il réessaie. Le blocage repose sur l'empreinte : un message de plus de 24 h non signalé n'en a plus, donc on ne peut plus bloquer à partir de lui (l'interface le dit).
- `SENDER_HASH_SECRET` (32 caractères minimum, distincte de `NUXT_SESSION_PASSWORD`) est obligatoire. La changer invalide les empreintes existantes.
- L'IP est lue dans `X-Forwarded-For` quand il est présent.

## Sécurité : compte, modération, production

- `OTP_HASH_SECRET` (32 caractères minimum) : clé HMAC dédiée au hash des codes de connexion, obligatoire.
- Les messages contenant un lien sont refusés par défaut (`MESSAGE_ALLOW_LINKS=true` pour les autoriser). Un utilisateur peut désactiver temporairement son lien public (page et API répondent alors 404, comme pour un pseudo inconnu).
- Compte : `GET /api/account/export` (export JSON), `DELETE /api/account` (suppression, messages et blocages en cascade). Boutons dans « Mon lien ».
- Production : `docker compose -f docker-compose.prod.yaml --env-file .env up -d --build` (aucun port exposé pour postgres/redis, mot de passe Redis, variables obligatoires).

## Changement de pseudo

- Le premier choix de pseudo est libre. Ensuite, un changement est possible au plus **une fois tous les 30 jours** (`users.username_changed_at`) ; trop tôt : 429 avec `Retry-After` et la date du prochain changement. `GET /api/account/username` renvoie l'état (`canChange`, `nextChangeAt`).
- L'**ancien pseudo est réservé 30 jours** à son ancien propriétaire (table `reserved_usernames`, anti-usurpation) : un autre utilisateur reçoit 409. Les réservations expirées sont purgées par la maintenance horaire du worker.
- L'ancien lien répond 404 (comme un pseudo inconnu) ; les messages déjà reçus sont conservés. Les autres appareils voient le nouveau pseudo via le contrôle de session.

## Révocation des sessions

- Chaque utilisateur a un `session_version` (table `users`), copié dans le cookie à la connexion. À chaque requête authentifiée (`requireValidSession`, et `GET /api/_auth/session` via le hook `fetch`), la version du cookie est comparée à celle de la base : si elle diffère ou si le compte n'existe plus, le cookie est effacé et la réponse est 401. Un cookie émis avant ce mécanisme (sans version) vaut 0.
- « Me déconnecter partout » (page *Mon lien*, `POST /api/auth/logout-all`) incrémente atomiquement `session_version` : tous les cookies existants, volés ou non, deviennent inutilisables immédiatement, appareil courant compris.
- Les flux temps réel (SSE) ouverts de l'utilisateur sont fermés par un événement Redis `revoked`.

## Mails : réessais

Les notifications de nouveaux messages sont regroupées : un seul mail par fenêtre de `NOTIFY_DELAY_MS` (5 min).

Chaque mail passe par la file BullMQ `mail` : 5 tentatives, attente exponentielle (5 s, 10 s, 20 s, 40 s). Si le serveur SMTP est indisponible, les mails partent dès son retour.

## Anti-bot (Cloudflare Turnstile)

L'envoi d'un message anonyme (`POST /api/public/[username]`) et la demande de code (`POST /api/auth/request-code`) exigent un jeton Turnstile (`turnstileToken` dans le corps), vérifié côté serveur avant toute écriture en base ou envoi de mail. Le jeton est à usage unique : le widget est réinitialisé après chaque envoi, et le bouton « Renvoyer le code » demande un nouveau jeton. L'IP du visiteur n'est pas transmise à Cloudflare. `verify-code` n'est pas concerné (le code OTP suffit).

| Variable | Rôle |
| --- | --- |
| `NUXT_PUBLIC_TURNSTILE_SITE_KEY` | Clé de site (publique, lue par le navigateur) |
| `TURNSTILE_SECRET_KEY` | Clé secrète (serveur uniquement, jamais exposée au client) |

- Obtenir les clés : tableau de bord Cloudflare > Turnstile > Add widget, puis **autoriser les domaines** du site (les vraies clés ne valident pas sur `localhost` sauf s'il est ajouté).
- Tests locaux : utilise les clés de test de Cloudflare (déjà dans `.env.example`) : site `1x00000000000000000000AA` et secret `1x0000000000000000000000000000000AA` (passent toujours), ou `2x00000000000000000000AB` / `2x0000000000000000000000000000000AA` (échouent toujours).
- Sans `TURNSTILE_SECRET_KEY` : refus (503) en production, contournement journalisé hors production.
- CSP : si une Content-Security-Policy est en place (en-têtes de sécurité), ajoute `https://challenges.cloudflare.com` dans `script-src`, `frame-src` et `connect-src`.

## Branches

| Branche | Rôle |
| --- | --- |
| `develop` | Branche par défaut : toutes les fonctionnalités y sont mergées |
| `staging` | Pré-production |
| `production` | Production |
| `feat/*`, `fix/*` | Une branche par fonctionnalité, créée depuis `develop` à jour, mergée sur `develop` **via pull request** |

Aucun fichier `.env` n'est versionné (seulement `.env.example`).

## Déploiement

Chaque push sur `develop` teste, construit l'image (GHCR) et la déploie sur le VPS (`https://thinkreveal.karyup.fr`). Mise en place, secrets, exploitation et risques : voir [`deploy/README.md`](deploy/README.md).

## À venir

Le blog (Directus) sera un projet de site web séparé.
