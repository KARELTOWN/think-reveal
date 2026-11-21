import IORedis from 'ioredis'

/**
 * Connexion Redis « échec rapide » pour les compteurs (limites de débit, limite d'envoi).
 * - `ready()` attend l'établissement de la connexion UNE seule fois (démarrage à froid) : sans cela, les toutes
 *   premières requêtes après le démarrage, reçues avant la connexion, contourneraient les limites.
 * - Ensuite, plus de file d'attente hors ligne : si Redis tombe, les commandes échouent aussitôt (le service
 *   continue, la limitation est dégradée et journalisée) au lieu de bloquer chaque requête.
 */
export function createFastRedis() {
  const client = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: 1,
    commandTimeout: 1500,
    connectTimeout: 2000,
    enableOfflineQueue: false,
    lazyConnect: true,
  })
  client.on('error', () => {})
  let first: Promise<void> | undefined
  const ready = () => (first ??= client.connect().then(() => undefined, () => undefined))
  return { client, ready }
}
