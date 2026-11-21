import type IORedis from 'ioredis'
import { createFastRedis } from './fastRedis'
import type { H3Event } from 'h3'

/** Magasin de compteurs à fenêtre fixe (Redis en production, mémoire dans les tests). */
export interface RateStore {
  /** Incrémente le compteur (la fenêtre démarre au premier passage) et renvoie sa valeur et le temps restant (s). */
  hit(key: string, windowSec: number): Promise<{ count: number; ttl: number }>
  /** Lit le compteur sans l'incrémenter. */
  peek(key: string): Promise<{ count: number; ttl: number }>
  /** Supprime le compteur. */
  reset(key: string): Promise<void>
}

// INCR + EXPIRE en une seule opération atomique : pas de clé sans expiration si le processus s'arrête entre les deux.
const HIT_SCRIPT = `local c = redis.call('INCR', KEYS[1])
if c == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
local t = redis.call('TTL', KEYS[1])
if t < 0 then redis.call('EXPIRE', KEYS[1], ARGV[1]) t = tonumber(ARGV[1]) end
return {c, t}`

export function createRedisStore(redis: Pick<IORedis, 'eval' | 'get' | 'ttl' | 'del'>, prefix = 'rl:', ready: () => Promise<void> = async () => {}): RateStore {
  return {
    async hit(key, windowSec) {
      await ready()
      const [count, ttl] = (await redis.eval(HIT_SCRIPT, 1, prefix + key, windowSec)) as [number, number]
      return { count, ttl }
    },
    async peek(key) {
      await ready()
      const [raw, ttl] = await Promise.all([redis.get(prefix + key), redis.ttl(prefix + key)])
      return { count: Number(raw ?? 0), ttl: Math.max(ttl, 0) }
    },
    async reset(key) {
      await ready()
      await redis.del(prefix + key)
    },
  }
}

/** Magasin en mémoire (tests). */
export function createMemoryStore(now: () => number = Date.now): RateStore {
  const map = new Map<string, { count: number; expires: number }>()
  const live = (key: string) => {
    const e = map.get(key)
    if (e && e.expires <= now()) map.delete(key)
    return map.get(key)
  }
  return {
    async hit(key, windowSec) {
      const e = live(key) ?? { count: 0, expires: now() + windowSec * 1000 }
      e.count++
      map.set(key, e)
      return { count: e.count, ttl: Math.ceil((e.expires - now()) / 1000) }
    },
    async peek(key) {
      const e = live(key)
      return e ? { count: e.count, ttl: Math.ceil((e.expires - now()) / 1000) } : { count: 0, ttl: 0 }
    },
    async reset(key) {
      map.delete(key)
    },
  }
}

let store: RateStore | undefined
/** Remplace le magasin (tests). */
export function setRateStore(s: RateStore | undefined) {
  store = s
}
function getStore(): RateStore {
  if (store) return store
  // Connexion dédiée « échec rapide » (celle de BullMQ réessaie indéfiniment) ; voir fastRedis.ts.
  const { client, ready } = createFastRedis()
  return (store = createRedisStore(client, 'rl:', ready))
}

/**
 * Redis indisponible : on laisse passer (disponibilité du service) plutôt que de bloquer tous les
 * utilisateurs. Le compteur d'essais par code en base reste actif comme dernier rempart.
 */
async function safely<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn()
  } catch (e) {
    console.error('[rateLimit] Redis indisponible, limitation ignorée :', (e as Error).message)
    return fallback
  }
}

export interface RateRule {
  /** Clé complète, p. ex. `request-code:ip:1.2.3.4`. */
  key: string
  limit: number
  windowSec: number
}

export interface RateResult {
  allowed: boolean
  /** Secondes avant de pouvoir réessayer (0 si autorisé). */
  retryAfter: number
}

/** Compte un passage pour chaque règle ; refuse si l'une d'elles est dépassée. */
export async function checkRateLimit(rules: RateRule[]): Promise<RateResult> {
  let retryAfter = 0
  for (const r of rules) {
    const { count, ttl } = await safely(() => getStore().hit(r.key, r.windowSec), { count: 0, ttl: 0 })
    if (count > r.limit) retryAfter = Math.max(retryAfter, ttl || r.windowSec)
  }
  return { allowed: retryAfter === 0, retryAfter }
}

export const tooManyRequests = (retryAfter: number, message = 'Trop de tentatives. Réessaie plus tard.') =>
  createError({ statusCode: 429, statusMessage: message, data: { retryAfter } })

/** Ajoute l'en-tête Retry-After si l'erreur est un 429 porteur d'un délai. */
export function applyRetryAfter(event: H3Event, e: unknown) {
  const err = e as { statusCode?: number; data?: { retryAfter?: number } }
  const wait = err?.data?.retryAfter
  if (err?.statusCode === 429 && wait) setResponseHeader(event, 'Retry-After', wait)
}

/** Applique les règles ; lève une 429 avec Retry-After si l'une est dépassée. */
export async function enforceRateLimit(event: H3Event, rules: RateRule[]) {
  const { allowed, retryAfter } = await checkRateLimit(rules)
  if (allowed) return
  setResponseHeader(event, 'Retry-After', retryAfter)
  throw tooManyRequests(retryAfter, `Trop de demandes. Réessaie dans ${Math.max(1, Math.ceil(retryAfter / 60))} min.`)
}

/** Verrou d'échecs : renvoie les secondes restantes si le seuil est atteint (jusqu'à la fin de la fenêtre), 0 sinon. */
export async function getLock(key: string, limit: number): Promise<number> {
  const { count, ttl } = await safely(() => getStore().peek(key), { count: 0, ttl: 0 })
  return count >= limit ? ttl || 1 : 0
}
export const recordFailure = (key: string, windowSec: number) => safely(() => getStore().hit(key, windowSec), { count: 0, ttl: 0 })
export const clearFailures = (key: string) => safely(() => getStore().reset(key), undefined)
