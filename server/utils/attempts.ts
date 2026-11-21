/**
 * Limiteur de tentatives par clé (ici l'id de session), en mémoire : fenêtre glissante simple.
 * Limite : par instance de l'app (non partagé entre plusieurs processus) ; suffisant pour freiner
 * l'énumération de pseudos par un compte connecté.
 */
const hits = new Map<string, number[]>()

export function tooManyAttempts(key: string, max: number, windowMs: number, now = Date.now()) {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs)
  if (recent.length >= max) {
    hits.set(key, recent)
    return true
  }
  recent.push(now)
  hits.set(key, recent)
  // Évite une croissance sans fin de la table.
  if (hits.size > 10_000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k)
  return false
}

export const resetAttempts = () => hits.clear()
