/**
 * Écoute le flux temps réel (SSE) de l'utilisateur connecté.
 * `onMessage` est appelé à chaque nouveau message ; `onReconnect` après une coupure,
 * pour rattraper ce qui a pu arriver pendant ce temps.
 */
export function useRealtime(handlers: { onMessage?: () => void; onReconnect?: () => void }) {
  let source: EventSource | undefined
  let opened = false
  const { loggedIn, fetch } = useUserSession()

  onMounted(() => {
    source = new EventSource('/api/realtime')
    source.addEventListener('ready', () => {
      if (opened) handlers.onReconnect?.()
      opened = true
    })
    source.addEventListener('message', () => handlers.onMessage?.())
    // EventSource se reconnecte seul avec un délai croissant, sauf si le serveur répond 401 (session
    // révoquée) : la connexion passe alors à CLOSED. On ne boucle pas : on relit la session et on repart
    // vers l'accueil si elle n'est plus valide.
    source.addEventListener('error', async () => {
      if (source?.readyState !== EventSource.CLOSED) return
      source.close()
      await fetch().catch(() => {})
      if (!loggedIn.value) await navigateTo('/')
    })
  })
  onBeforeUnmount(() => source?.close())
}
