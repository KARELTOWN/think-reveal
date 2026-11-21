/**
 * Classement des erreurs de navigator.share / navigator.clipboard.write (testable sans navigateur).
 * - abort : l'utilisateur a fermé la feuille de partage (pas une erreur, aucun message) ;
 * - gesture : le navigateur refuse faute d'activation utilisateur récente (geste expiré) ou d'autorisation :
 *   on demande de toucher à nouveau, on ne conseille pas de télécharger ;
 * - unsupported : le partage de fichiers n'existe pas ici (NotSupportedError, TypeError) : on bascule sur le presse-papiers ;
 * - other : tout le reste (message précis, nom de l'erreur dans la console pour le diagnostic).
 */
export type ShareErrorKind = 'abort' | 'gesture' | 'unsupported' | 'other'

export function shareErrorName(e: unknown): string {
  if (e && typeof e === 'object') {
    const n = (e as { name?: unknown }).name
    if (typeof n === 'string' && n) return n
  }
  return typeof e === 'string' && e ? 'Error' : 'UnknownError'
}

export function classifyShareError(e: unknown): ShareErrorKind {
  switch (shareErrorName(e)) {
    case 'AbortError': return 'abort'
    case 'NotAllowedError': return 'gesture'
    case 'NotSupportedError':
    case 'TypeError': return 'unsupported'
    default: return 'other'
  }
}

export const SHARE_MESSAGES = {
  gesture: 'Touche à nouveau pour partager.',
  preparing: "Préparation de l'image… touche à nouveau dans un instant.",
  ready: "L'image est prête : touche à nouveau pour partager.",
} as const

/** Message affiché pour une erreur « autre » : précis (nom de l'erreur), sans accuser un simple délai. */
export function otherShareMessage(e: unknown): string {
  return `Le partage a échoué (${shareErrorName(e)}). Essaie « Télécharger » puis publie l'image depuis ta galerie.`
}
