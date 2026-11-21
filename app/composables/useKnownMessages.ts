export interface KnownMessage { id: string; body: string; readAt: string | null; createdAt: string }

/**
 * Messages déjà connus du navigateur (remplis par la liste /messages, côté client seulement : jamais dans la charge utile
 * du rendu serveur). La page de détail s'affiche tout de suite avec eux et se met à jour en arrière-plan,
 * au lieu d'attendre une requête réseau avant de s'ouvrir.
 * Ils sont liés au compte connecté : un autre compte sur le même onglet repart de zéro.
 */
export function useKnownMessages() {
  const { user } = useUserSession()
  const store = useState<{ owner: string; items: Record<string, KnownMessage> }>('thr:known-messages', () => ({ owner: '', items: {} }))
  const owner = () => user.value?.username ?? ''
  function remember(items: KnownMessage[]) {
    if (!import.meta.client || !owner()) return
    if (store.value.owner !== owner()) store.value = { owner: owner(), items: {} }
    const all = store.value.items
    for (const m of items) all[m.id] = { id: m.id, body: m.body, readAt: m.readAt, createdAt: m.createdAt }
  }
  function lookup(id: string): KnownMessage | undefined {
    return owner() && store.value.owner === owner() ? store.value.items[id] : undefined
  }
  function markRead(id: string) {
    const m = lookup(id)
    if (m && !m.readAt) m.readAt = new Date().toISOString()
  }
  function forget(id: string) { delete store.value.items[id] }
  return { remember, lookup, markRead, forget }
}
