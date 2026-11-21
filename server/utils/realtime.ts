import { EventEmitter } from 'node:events'
import type IORedis from 'ioredis'
import { createRedis } from '../queue/mail'

/**
 * Temps réel par Redis pub/sub : l'API publie, chaque route SSE écoute.
 * Fonctionne avec plusieurs instances de l'app (Redis relaie entre elles).
 * Les événements ne contiennent jamais le texte du message ni d'info sur l'expéditeur.
 */
export type RealtimeEvent =
  | { type: 'message'; id: string; createdAt: string }
  /** Sessions révoquées : le flux SSE de l'utilisateur doit se fermer. */
  | { type: 'revoked' }

const channel = (userId: string) => `rt:user:${userId}`

let publisher: IORedis | undefined
let subscriber: IORedis | undefined
const bus = new EventEmitter().setMaxListeners(0)

export async function publishToUser(userId: string, event: RealtimeEvent) {
  publisher ??= createRedis()
  await publisher.publish(channel(userId), JSON.stringify(event))
}

function getSubscriber() {
  if (!subscriber) {
    subscriber = createRedis()
    subscriber.on('message', (ch, payload) => bus.emit(ch, payload))
  }
  return subscriber
}

/** Écoute les événements d'un utilisateur ; renvoie la fonction pour arrêter d'écouter. */
export async function subscribeToUser(userId: string, listener: (event: RealtimeEvent) => void) {
  const ch = channel(userId)
  const handler = (payload: string) => listener(JSON.parse(payload))
  if (bus.listenerCount(ch) === 0) await getSubscriber().subscribe(ch)
  bus.on(ch, handler)
  return async () => {
    bus.off(ch, handler)
    if (bus.listenerCount(ch) === 0) await getSubscriber().unsubscribe(ch).catch(() => {})
  }
}
