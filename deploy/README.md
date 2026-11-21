# Déploiement de ThinkReveal sur le VPS

Chaque push sur la branche `develop` déploie automatiquement l'application sur le VPS (Ubuntu, Docker Compose) à l'adresse https://thinkreveal.karyup.fr.

## 1. Vue d'ensemble

```
push develop ──► tests (ci.yml, réutilisé) ──► build de l'image ──► GHCR ──► VPS (SSH)
                                                ghcr.io/kareltown/thinkreveal:develop et :<sha>
```

Le workflow `.github/workflows/deploy.yml` enchaîne trois jobs :

1. `test` : appelle le CI existant (typecheck + tests avec Postgres et Redis de service).
2. `build` : construit l'image unique (app et worker) et la publie sur GHCR avec les tags `develop` et `<sha>` (cache `gha`).
3. `deploy` (environnement GitHub `production-develop`) : pré-vol (`/opt/thinkreveal/.env` présent et sans `CHANGE_ME`), envoi de `compose.prod.yaml` et du site Caddy, connexion GHCR, `docker compose pull`, démarrage de Postgres/Redis, **migrations** (`npm run db:migrate`) avant le démarrage, `up -d --remove-orphans`, validation et rechargement du Caddy de DocBanq, vérification de santé interne (`/api/health`, jusqu'à 5 min) puis externe (HTTPS), enregistrement du tag sain dans `/opt/thinkreveal/.last_good_tag`.

Si la santé interne échoue, la pile repart sur l'ancien tag (`.last_good_tag`), les 80 dernières lignes de journaux de `app` et `worker` sont affichées et le job échoue. Les migrations n'étant pas rejouées en arrière, elles doivent rester compatibles avec la version précédente (ajouts, pas de suppression immédiate).

Sur le serveur :

| Élément | Emplacement |
| --- | --- |
| Pile Compose, `.env`, `.last_good_tag` | `/opt/thinkreveal` (projet Compose `thinkreveal`) |
| Site Caddy | `/opt/docbanq/caddy-sites/thinkreveal.caddy` |
| HTTPS, ports 80/443 | conteneur `caddy` de DocBanq (`/opt/docbanq/compose.prod.yaml`) |

L'app n'expose aucun port sur l'hôte : Caddy la joint par le réseau Docker `docbanq-prod_default` (alias `thinkreveal-app:3000`). Postgres et Redis ne sont que sur le réseau privé `internal` de la pile.

## 2. Prérequis unique côté DocBanq (à faire AVANT le premier déploiement)

Le Caddy de DocBanq lit un Caddyfile que **le workflow de DocBanq recopie sur le VPS à chaque push** : y ajouter ThinkReveal à la main serait écrasé. Il faut donc, une seule fois, modifier le dépôt `KARELTOWN/docbanqback` pour que Caddy importe un répertoire de sites externe (`/opt/docbanq/caddy-sites`), que ce workflow ne touche pas.

Dans `docker/prod/Caddyfile`, ajouter **en fin de fichier** :

```caddy
import /etc/caddy/sites/*.caddy
```

Dans `compose.prod.yaml`, service `caddy`, ajouter ce volume (à la suite de ceux existants) :

```yaml
    volumes:
      # ... volumes existants ...
      - /opt/docbanq/caddy-sites:/etc/caddy/sites:ro
```

Ce changement doit être **déployé** (push sur la branche de DocBanq et workflow terminé) avant le premier déploiement de ThinkReveal. Le répertoire `/opt/docbanq/caddy-sites` doit exister avant ce déploiement (`deploy/bootstrap.sh` le crée ; sinon `mkdir -p /opt/docbanq/caddy-sites`), faute de quoi le volume serait créé par Docker avec le mauvais propriétaire. Un `import` sans fichier correspondant est sans effet pour DocBanq.

Le workflow de ThinkReveal vérifie cette condition et s'arrête avec un message explicite si l'import est absent.

## 3. Secrets du dépôt GitHub

Mêmes noms et mêmes valeurs que pour DocBanq. Valeurs à saisir à l'invite (aucune n'est écrite ici) :

```bash
gh secret set VPS_HOST -R KARELTOWN/think-reveal
gh secret set VPS_USER -R KARELTOWN/think-reveal
gh secret set VPS_SSH_KEY -R KARELTOWN/think-reveal < chemin/vers/la_cle_privee_de_deploiement
gh secret set VPS_KNOWN_HOSTS -R KARELTOWN/think-reveal   # sortie de : ssh-keyscan -H <ip-du-vps>
```

| Secret | Contenu |
| --- | --- |
| `VPS_HOST` | adresse du VPS |
| `VPS_USER` | utilisateur SSH (doit pouvoir utiliser Docker et écrire dans `/opt/thinkreveal` et `/opt/docbanq/caddy-sites`) |
| `VPS_SSH_KEY` | clé privée SSH de déploiement |
| `VPS_KNOWN_HOSTS` | ligne(s) `known_hosts` du VPS (empreinte vérifiée, pas de confiance aveugle) |

Le jeton GHCR est le `GITHUB_TOKEN` du job : il passe uniquement sur l'entrée standard de `docker login` et la session est fermée en fin de job. Aucun secret applicatif n'est dans GitHub : ils vivent dans `/opt/thinkreveal/.env`.

Au premier run, GitHub crée l'environnement `production-develop` (Settings > Environments) ; on peut y exiger une validation manuelle.

## 4. Premier déploiement pas à pas

1. **Bootstrap du serveur** (une seule fois, idempotent, n'écrase jamais un `.env`) :
   ```bash
   ssh user@2.25.9.224 'bash -s' < deploy/bootstrap.sh
   ```
   Il crée `/opt/thinkreveal` (750) et `/opt/docbanq/caddy-sites`, génère `/opt/thinkreveal/.env` (600) avec des secrets aléatoires et liste ce qui reste à renseigner.
2. **Renseigner le `.env`** sur le VPS (`nano /opt/thinkreveal/.env`) : clés Turnstile, SMTP, nom d'éditeur, email de contact (voir `deploy/env.example`). Tant qu'il reste `CHANGE_ME`, le déploiement est refusé.
3. **Appliquer le patch DocBanq** (section 2) et attendre la fin de son déploiement.
4. **Créer les secrets GitHub** (section 3).
5. **Déployer** : pousser sur `develop`, ou lancer le workflow à la main (`gh workflow run deploy.yml -R KARELTOWN/think-reveal --ref develop`).
6. Au premier accès HTTPS, Caddy obtient le certificat (quelques secondes à une minute) ; le workflow réessaie la vérification externe pendant ~2 minutes.

## 5. Exploitation

À exécuter sur le VPS, dans `/opt/thinkreveal` (`export COMPOSE_FILE=compose.prod.yaml` évite l'option `-f`).

```bash
cd /opt/thinkreveal
docker compose -f compose.prod.yaml ps                       # état et santé
docker compose -f compose.prod.yaml logs -f --tail 100 app worker
docker compose -f compose.prod.yaml restart app worker       # relancer
docker compose -f compose.prod.yaml exec -T app wget -qO- http://127.0.0.1:3000/api/health
cat .last_good_tag                                           # dernier déploiement sain
```

**Rollback manuel** vers un commit déjà publié (le tag est le sha complet du commit) :

```bash
cd /opt/thinkreveal
APP_TAG=<sha> docker compose -f compose.prod.yaml up -d
```

(Voir aussi les images disponibles : https://github.com/KARELTOWN/think-reveal/pkgs/container/thinkreveal.) Les migrations déjà appliquées ne sont pas annulées.

**Sauvegarde de la base** :

```bash
cd /opt/thinkreveal
docker compose -f compose.prod.yaml exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' > thinkreveal-$(date +%F).dump
chmod 600 thinkreveal-*.dump
```

**Restauration** (remplace le contenu actuel) :

```bash
docker compose -f compose.prod.yaml stop app worker
docker compose -f compose.prod.yaml exec -T postgres sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner' < thinkreveal-AAAA-MM-JJ.dump
docker compose -f compose.prod.yaml start app worker
```

Copier régulièrement les sauvegardes hors du serveur (le volume `pgdata` n'est pas une sauvegarde).

**Mise à jour des secrets** : modifier `/opt/thinkreveal/.env`, puis `docker compose -f compose.prod.yaml up -d --force-recreate app worker`. Attention : changer `NUXT_SESSION_PASSWORD` déconnecte tout le monde, `OTP_HASH_SECRET` invalide les codes en cours, `SENDER_HASH_SECRET` rompt la corrélation avec les empreintes existantes. `POSTGRES_PASSWORD` ne se change pas seulement dans le `.env` : il faut aussi exécuter `ALTER USER` dans la base. Secrets GitHub : relancer `gh secret set ...` (section 3).

**Test local de la pile** : `APP_IMAGE=thinkreveal APP_TAG=test DOCBANQ_NETWORK=<réseau-de-test> docker compose -f deploy/compose.prod.yaml --env-file <.env-de-test> up -d` (le réseau doit exister : `docker network create <réseau-de-test>`).

## 6. Risques et points d'attention

- **Mémoire du VPS (4 Go partagés)** : les limites cumulées de DocBanq dépassent déjà ~3,4 Go ; ThinkReveal ajoute ~800 Mo (postgres 256 Mo, redis 64 Mo, app 320 Mo, worker 160 Mo). Les limites sont des plafonds, mais un manque de mémoire peut provoquer des arrêts OOM. Surveiller :
  ```bash
  free -h
  docker stats --no-stream
  docker inspect -f '{{.Name}} OOMKilled={{.State.OOMKilled}} restarts={{.RestartCount}}' $(docker ps -aq)
  dmesg -T | grep -i 'out of memory'
  ```
  Pistes : ajouter du swap (par ex. `fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile`, puis l'inscrire dans `/etc/fstab`), ou passer à un VPS supérieur (KVM 2).
- **Certificat émis au premier accès** : Caddy ne demande le certificat de `thinkreveal.karyup.fr` qu'au rechargement et au premier accès ; la vérification externe du workflow retente quelques fois. S'il échoue : `docker compose -f /opt/docbanq/compose.prod.yaml logs --tail 100 caddy`.
- **DNS** : l'enregistrement de `thinkreveal.karyup.fr` vers 2.25.9.224 est déjà en place ; ne pas le modifier (sinon l'émission du certificat échoue).
- **Un seul proxy, donc `TRUST_PROXY=1`** : seul le Caddy de DocBanq se trouve devant l'app. Si un autre proxy ou CDN (par exemple le proxy Cloudflare) était ajouté devant, passer à 2, faute de quoi l'adresse IP vue (limitations de débit) serait fausse.
- **Turnstile** : autoriser le domaine `thinkreveal.karyup.fr` dans le widget du tableau de bord Cloudflare, sinon les envois et demandes de code échouent.
- **Alias réseau** : Compose donne aussi à l'app l'alias `app` sur le réseau de DocBanq. Si un service de DocBanq s'appelle `app`, ses conteneurs pourraient résoudre le nôtre ; Caddy n'utilise que `thinkreveal-app`, donc sans effet pour lui.
- **Dépendance au workflow de DocBanq** : `/opt/docbanq/compose.prod.yaml` et le nom du service `caddy` sont supposés stables ; s'ils changent, adapter l'étape Caddy de `deploy.yml`.
