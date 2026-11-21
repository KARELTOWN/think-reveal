#!/usr/bin/env bash
# Préparation UNIQUE du VPS pour ThinkReveal (idempotente, n'écrase jamais un .env existant).
#   ssh user@vps 'bash -s' < deploy/bootstrap.sh
# ou directement sur le serveur : bash deploy/bootstrap.sh
# Variables (valeurs par défaut) : THINKREVEAL_DIR=/opt/thinkreveal  CADDY_SITES_DIR=/opt/docbanq/caddy-sites
set -euo pipefail

THINKREVEAL_DIR="${THINKREVEAL_DIR:-/opt/thinkreveal}"
CADDY_SITES_DIR="${CADDY_SITES_DIR:-/opt/docbanq/caddy-sites}"
ENV_FILE="$THINKREVEAL_DIR/.env"

if ! command -v openssl >/dev/null 2>&1; then
  echo "Erreur : openssl est requis pour générer les secrets." >&2
  exit 1
fi

mkdir -p "$THINKREVEAL_DIR" "$CADDY_SITES_DIR"
chmod 750 "$THINKREVEAL_DIR"
echo "Répertoires prêts : $THINKREVEAL_DIR (750), $CADDY_SITES_DIR"

if [ -e "$ENV_FILE" ]; then
  echo "Le fichier $ENV_FILE existe déjà : il est conservé tel quel."
else
  # Les secrets restent dans des variables et vont directement dans le fichier : jamais affichés.
  pg_password="$(openssl rand -hex 32)"
  redis_password="$(openssl rand -hex 32)" # hexadécimal : inséré tel quel dans REDIS_URL
  session_password="$(openssl rand -hex 32)"
  sender_secret="$(openssl rand -hex 32)"
  otp_secret="$(openssl rand -hex 32)"

  umask 077
  cat > "$ENV_FILE" <<EOF
# /opt/thinkreveal/.env : généré par deploy/bootstrap.sh. Ne jamais versionner. Modèle commenté : deploy/env.example
# Toute valeur CHANGE_ME bloque le déploiement : à remplacer à la main.

# --- Postgres ---
POSTGRES_USER=thinkreveal
POSTGRES_DB=thinkreveal
POSTGRES_PASSWORD=$pg_password

# --- Redis (hexadécimal) ---
REDIS_PASSWORD=$redis_password

# --- Secrets applicatifs ---
NUXT_SESSION_PASSWORD=$session_password
SENDER_HASH_SECRET=$sender_secret
OTP_HASH_SECRET=$otp_secret

# --- Cloudflare Turnstile (autoriser thinkreveal.karyup.fr dans le tableau de bord) ---
NUXT_PUBLIC_TURNSTILE_SITE_KEY=CHANGE_ME
TURNSTILE_SECRET_KEY=CHANGE_ME

# --- Mail ---
SMTP_HOST=CHANGE_ME
SMTP_PORT=587
SMTP_USER=CHANGE_ME
SMTP_PASS=CHANGE_ME
SMTP_SECURE=false
MAIL_FROM="ThinkReveal <no-reply@karyup.fr>"
NOTIFY_DELAY_MS=300000

# --- Pages légales ---
NUXT_PUBLIC_PUBLISHER_NAME=CHANGE_ME
NUXT_PUBLIC_CONTACT_EMAIL=CHANGE_ME

# MESSAGE_ALLOW_LINKS=true
EOF
  chmod 600 "$ENV_FILE"
  unset pg_password redis_password session_password sender_secret otp_secret
  echo "Fichier $ENV_FILE créé (chmod 600) avec des secrets aléatoires (non affichés)."
fi

echo
remaining="$(grep -E '^[^#]*CHANGE_ME' "$ENV_FILE" | cut -d= -f1 || true)"
if [ -n "$remaining" ]; then
  echo "Variables restant à renseigner dans $ENV_FILE :"
  while IFS= read -r name; do echo "  - $name"; done <<< "$remaining"
else
  echo "Aucune valeur CHANGE_ME restante dans $ENV_FILE."
fi
echo
echo "Suite : appliquer le patch DocBanq (import des sites Caddy) puis pousser sur develop. Voir deploy/README.md."
