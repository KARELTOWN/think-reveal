import { subscribeToUser } from '../utils/realtime'

const HEARTBEAT_MS = 25_000

// Flux SSE privé : n'envoie que les événements de l'utilisateur connecté.
export default defineEventHandler(async (event) => {
  const { user } = await requireValidSession(event)
  setResponseHeader(event, 'X-Accel-Buffering', 'no') // nginx : ne pas mettre le flux en tampon
  const stream = createEventStream(event)

  const unsubscribe = await subscribeToUser(user.id, (e) => {
    if (e.type === 'revoked') {
      // Sessions révoquées : on coupe le flux ; la reconnexion du client recevra un 401.
      void stream.close()
      return
    }
    stream.push({ event: e.type, data: JSON.stringify({ id: e.id, createdAt: e.createdAt }) })
  })
  // Un proxy ferme les connexions silencieuses : un battement régulier garde le flux ouvert.
  const heartbeat = setInterval(() => stream.push({ event: 'ping', data: '' }), HEARTBEAT_MS)
  stream.onClosed(async () => {
    clearInterval(heartbeat)
    await unsubscribe()
  })
  // Pas de await : la réponse n'est branchée sur le flux qu'au send() ci-dessous.
  void stream.push({ event: 'ready', data: '' })
  return stream.send()
})
