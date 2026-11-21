import { sql } from 'drizzle-orm'
import IORedis from 'ioredis'
import { getDb } from '../db'
import { log, errMsg } from '../utils/logger'

const withTimeout = <T>(p: Promise<T>, ms = 2000) =>
  Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('délai dépassé')), ms))])

async function checkRedis() {
  // Connexion jetable à échec rapide : ne dépend pas de l'état des clients partagés.
  const redis = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', { maxRetriesPerRequest: 0, enableOfflineQueue: false, connectTimeout: 2000, lazyConnect: true })
  redis.on('error', () => {})
  try {
    await withTimeout(redis.connect())
    await withTimeout(redis.ping())
  } finally {
    redis.disconnect()
  }
}

// Santé : 200 si Postgres et Redis répondent, 503 sinon. Aucun détail interne n'est exposé.
export default defineEventHandler(async (event) => {
  const [db, redis] = await Promise.all([
    withTimeout((async () => (await getDb()).execute(sql`select 1`))()).then(() => true, (e) => (log('warn', 'health : Postgres KO', { error: errMsg(e) }), false)),
    checkRedis().then(() => true, (e) => (log('warn', 'health : Redis KO', { error: errMsg(e) }), false)),
  ])
  const ok = db && redis
  setResponseStatus(event, ok ? 200 : 503)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return { status: ok ? 'ok' : 'degraded', postgres: db ? 'ok' : 'ko', redis: redis ? 'ok' : 'ko' }
})
