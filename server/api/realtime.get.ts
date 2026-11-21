import { subscribeToUser, onRealtimeReconnect } from '../utils/realtime'

const HEARTBEAT_MS = 25_000
const MAX_STREAMS_PER_USER = 5

// Flux ouverts par utilisateur (dans ce processus), du plus ancien au plus récent.
const openStreams = new Map<string, Array<{ close: () => Promise<void> | void }>>()

// Flux SSE privé : n'envoie que les événements de l'utilisateur connecté.
export default defineEventHandler(async (event) => {
  const { user } = await requireValidSession(event)
  const sid = user.sid
  setResponseHeader(event, 'X-Accel-Buffering', 'no') // nginx : ne pas mettre le flux en tampon
  const stream = createEventStream(event)

  // Au-delà de MAX_STREAMS_PER_USER flux simultanés, le plus ancien est fermé (le navigateur se reconnecte seul).
  const list = openStreams.get(user.id) ?? []
  openStreams.set(user.id, list)
  const entry = { close: () => stream.close() }
  list.push(entry)
  while (list.length > MAX_STREAMS_PER_USER) void Promise.resolve(list.shift()!.close()).catch(() => {})

  const unsubscribe = await subscribeToUser(user.id, (e) => {
    if (e.type === 'revoked') {
      // Révocation d'une seule session (sid) : les flux des autres appareils restent ouverts.
      if (e.sid && e.sid !== sid) return
      // On coupe le flux ; la reconnexion du client recevra un 401.
      void stream.close()
      return
    }
    stream.push({ event: e.type, data: JSON.stringify({ id: e.id, createdAt: e.createdAt }) })
  })
  // Après une coupure Redis, des événements ont pu être perdus : 'ready' fait recharger le client.
  const stopReconnect = onRealtimeReconnect(() => void stream.push({ event: 'ready', data: '' }))
  // Un proxy ferme les connexions silencieuses : un battement régulier garde le flux ouvert.
  const heartbeat = setInterval(() => stream.push({ event: 'ping', data: '' }), HEARTBEAT_MS)
  stream.onClosed(async () => {
    clearInterval(heartbeat)
    stopReconnect()
    const i = list.indexOf(entry)
    if (i >= 0) list.splice(i, 1)
    if (!list.length) openStreams.delete(user.id)
    await unsubscribe()
  })
  // Pas de await : la réponse n'est branchée sur le flux qu'au send() ci-dessous.
  void stream.push({ event: 'ready', data: '' })
  return stream.send()
})
