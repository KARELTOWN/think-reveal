/**
 * Règles du pseudo, partagées entre le client (validation en direct) et le serveur (source de vérité).
 */
export const USERNAME_MIN = 3
export const USERNAME_MAX = 20
export const USERNAME_HELP = `Entre ${USERNAME_MIN} et ${USERNAME_MAX} caractères : lettres sans accent, chiffres ou _ (pas de @, d'espace ni de point).`
export const RESERVED_USERNAMES: ReadonlySet<string> = new Set(['api', 'auth', 'blog', 'messages', 'pseudo', 'verify', 'admin', 'sitemap', 'robots', 'lien', 'settings', 'confidentialite', 'conditions', 'cgu', 'mentions-legales'])

/** Retire les espaces et les « @ » du début (on tape souvent « @pseudo »). */
export function stripLeadingAt(raw: string): string {
  return raw.replace(/^[\s@]+/, '')
}

/** Forme canonique : sans « @ » ni espaces autour, en minuscules. */
export function normalizeUsername(raw: string): string {
  return stripLeadingAt(raw).trim().toLowerCase()
}

const label = (c: string) => (/\s/.test(c) ? 'espace' : c)

/** Renvoie le message d'erreur précis, ou null si le pseudo (déjà normalisé) est valide. */
export function validateUsername(name: string): string | null {
  const bad = [...new Set([...name].filter((c) => !/[a-z0-9_]/.test(c)))]
  if (bad.length) return `Caractères non autorisés : ${bad.map((c) => `« ${label(c)} »`).join(', ')}. Utilise des lettres sans accent, des chiffres ou _.`
  if (name.length < USERNAME_MIN) return `Il faut au moins ${USERNAME_MIN} caractères.`
  if (name.length > USERNAME_MAX) return `${USERNAME_MAX} caractères maximum.`
  if (RESERVED_USERNAMES.has(name)) return 'Ce nom est réservé, choisis-en un autre.'
  return null
}

/** Délai minimal entre deux changements de pseudo, et durée de réservation de l'ancien pseudo. */
export const USERNAME_COOLDOWN_DAYS = 30
