# --- 1. Build : compile l'app Nuxt (.output autonome) ---
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# --- 2. Dépendances d'exécution du worker (bullmq, drizzle, nodemailer…) + tsx qui le lance ---
FROM node:22-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev \
 && npm install --no-save --omit=dev "tsx@$(node -p "require('./package.json').devDependencies.tsx")" \
 && npm cache clean --force

# --- 3. Image d'exécution : sans outils de build ni sources du front, utilisateur non-root ---
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.output ./.output
COPY --chown=node:node package*.json ./
# Le worker (`npm run worker`, via tsx) importe server/ ; l'app lit aussi server/db/migrations au démarrage.
COPY --chown=node:node worker ./worker
COPY --chown=node:node server ./server
# Étape de déploiement dédiée des migrations : `npm run db:migrate` (scripts/migrate.ts).
COPY --chown=node:node scripts ./scripts
USER node
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
