/**
 * Écoute le flux temps réel (SSE) de l'utilisateur connecté.
 * `onMessage` est appelé à chaque nouveau message ; `onReconnect` après une coupure,
 * pour rattraper ce qui a pu arriver pendant ce temps.
 */
export function useRealtime(handlers: { onMessage?: () => void; onReconnect?: () => void }) {
  let source: EventSource | undefined
  let opened = false

  onMounted(() => {
    source = new EventSource('/api/realtime')
    source.addEventListener('ready', () => {
      if (opened) handlers.onReconnect?.()
      opened = true
    })
    source.addEventListener('message', () => handlers.onMessage?.())
    // EventSource se reconnecte seul avec un délai croissant.
  })
  onBeforeUnmount(() => source?.close())
}
