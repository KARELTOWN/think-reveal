import { EventEmitter } from 'node:events'
import type IORedis from 'ioredis'
import { createRedis } from '../queue/mail'
import { log, errMsg } from './logger'

/**
 * Temps réel par Redis pub/sub : l'API publie, chaque route SSE écoute.
 * Fonctionne avec plusieurs instances de l'app (Redis relaie entre elles).
 * Les événements ne contiennent jamais le texte du message ni d'info sur l'expéditeur.
 */
export type RealtimeEvent =
  | { type: 'message'; id: string; createdAt: string }
  /**
   * Session(s) révoquée(s) : sans `sid`, tous les flux SSE de l'utilisateur se ferment (« Me déconnecter
   * partout ») ; avec `sid`, seuls ceux de cette session (déconnexion simple d'un appareil).
   */
  | { type: 'revoked'; sid?: string }

const channel = (userId: string) => `rt:user:${userId}`

let publisher: IORedis | undefined
let subscriber: IORedis | undefined
const bus = new EventEmitter().setMaxListeners(0)
const RECONNECT = 'rt:reconnect'

export async function publishToUser(userId: string, event: RealtimeEvent) {
  // Les erreurs de connexion sont journalisées par createRedis() (écouteur 'error') : pas de plantage.
  publisher ??= createRedis()
  await publisher.publish(channel(userId), JSON.stringify(event))
}

function getSubscriber() {
  if (!subscriber) {
    subscriber = createRedis()
    subscriber.on('message', (ch, payload) => bus.emit(ch, payload))
    // ioredis se ré-abonne seul après une reconnexion ; les événements publiés pendant la coupure sont
    // perdus : on prévient les flux ouverts pour que les navigateurs rechargent leur boîte de réception.
    let ready = false
    subscriber.on('ready', () => {
      if (ready) {
        log('info', 'Redis temps réel reconnecté, ré-abonnement effectué')
        bus.emit(RECONNECT)
      }
      ready = true
    })
  }
  return subscriber
}

/** Appelé quand la connexion Redis du temps réel revient après une coupure. Renvoie la fonction d'arrêt. */
export function onRealtimeReconnect(cb: () => void) {
  bus.on(RECONNECT, cb)
  return () => void bus.off(RECONNECT, cb)
}

/** Écoute les événements d'un utilisateur ; renvoie la fonction pour arrêter d'écouter. */
export async function subscribeToUser(userId: string, listener: (event: RealtimeEvent) => void) {
  const ch = channel(userId)
  const handler = (payload: string) => {
    try {
      listener(JSON.parse(payload))
    } catch (e) {
      log('warn', 'événement temps réel illisible', { error: errMsg(e) })
    }
  }
  if (bus.listenerCount(ch) === 0) await getSubscriber().subscribe(ch)
  bus.on(ch, handler)
  return async () => {
    bus.off(ch, handler)
    if (bus.listenerCount(ch) === 0) await getSubscriber().unsubscribe(ch).catch((e) => log('warn', 'désabonnement Redis échoué', { error: errMsg(e) }))
  }
}
