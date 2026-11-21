import IORedis from 'ioredis'
import { log, errMsg } from './logger'

export const SEND_WINDOW_SEC = 10 * 60
export const MAX_PER_WINDOW = 10 // par expéditeur, par fenêtre
export const MAX_PER_RECIPIENT = 30

// INCR + EXPIRE atomiques (script Lua) : la clé n'existe jamais sans durée de vie.
const INCR_SCRIPT = `
local n = redis.call('INCR', KEYS[1])
if n == 1 or redis.call('TTL', KEYS[1]) < 0 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return {n, redis.call('TTL', KEYS[1])}`

let client: IORedis | undefined
function getClient() {
  if (!client) {
    // Échec rapide (pas de file d'attente hors ligne) : un Redis en panne ne doit pas bloquer l'envoi.
    client = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: 2000,
      commandTimeout: 1500,
    })
    client.on('error', (e) => log('warn', 'sendLimit : erreur Redis', { error: errMsg(e) }))
  }
  return client
}

// Repli en mémoire (par processus) si Redis est indisponible : limite approximative mais non nulle.
const local = new Map<string, { n: number; resetAt: number }>()
function localHit(key: string, windowSec: number) {
  const now = Date.now()
  if (local.size > 10_000) for (const [k, v] of local) if (v.resetAt <= now) local.delete(k)
  const cur = local.get(key)
  if (!cur || cur.resetAt <= now) {
    local.set(key, { n: 1, resetAt: now + windowSec * 1000 })
    return { n: 1, ttl: windowSec }
  }
  return { n: ++cur.n, ttl: Math.max(1, Math.ceil((cur.resetAt - now) / 1000)) }
}

/** Incrémente le compteur `key` (fenêtre fixe) ; renvoie sa valeur et le TTL restant (s). Repli mémoire + journal si Redis échoue. */
export async function hit(key: string, windowSec = SEND_WINDOW_SEC): Promise<{ n: number; ttl: number }> {
  try {
    const [n, ttl] = (await getClient().eval(INCR_SCRIPT, 1, key, windowSec)) as [number, number]
    return { n: Number(n), ttl: Math.max(1, Number(ttl)) }
  } catch (e) {
    log('warn', 'sendLimit : Redis indisponible, repli en mémoire', { error: errMsg(e) })
    return localHit(key, windowSec)
  }
}

export type SendLimitResult = { status: 'ok' | 'sender' | 'recipient'; retryAfter: number }

/** Compte un envoi pour l'expéditeur (empreinte) et le destinataire ; dit quelle limite est dépassée et dans combien de secondes réessayer (TTL restant de la clé). */
export async function checkSendLimits(senderHash: string, userId: string): Promise<SendLimitResult> {
  const s = await hit(`sendlimit:s:${senderHash}`)
  if (s.n > MAX_PER_WINDOW) return { status: 'sender', retryAfter: s.ttl }
  const u = await hit(`sendlimit:u:${userId}`)
  if (u.n > MAX_PER_RECIPIENT) return { status: 'recipient', retryAfter: u.ttl }
  return { status: 'ok', retryAfter: 0 }
}
