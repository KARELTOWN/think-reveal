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

## Mails : réessais

Les notifications de nouveaux messages sont regroupées : un seul mail par fenêtre de `NOTIFY_DELAY_MS` (5 min).

Chaque mail passe par la file BullMQ `mail` : 5 tentatives, attente exponentielle (5 s, 10 s, 20 s, 40 s). Si le serveur SMTP est indisponible, les mails partent dès son retour.

## Branches

| Branche | Rôle |
| --- | --- |
| `develop` | Branche par défaut : toutes les fonctionnalités y sont mergées |
| `staging` | Pré-production |
| `production` | Production |
| `feat/*`, `fix/*` | Une branche par fonctionnalité, créée depuis `develop` à jour, mergée sur `develop` **via pull request** |

Aucun fichier `.env` n'est versionné (seulement `.env.example`).

## À venir

Le blog (Directus) sera un projet de site web séparé.
