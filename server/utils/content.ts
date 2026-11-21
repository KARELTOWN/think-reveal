/**
 * Contrôle de contenu simple, côté serveur : par défaut les messages contenant un lien sont refusés
 * (vecteur principal de spam, d'hameçonnage et de contenu malveillant). Les messages anonymes n'ont
 * pas besoin de liens. Mettre MESSAGE_ALLOW_LINKS=true pour désactiver ce contrôle.
 * Choix volontairement simple : pas de colonne par utilisateur, donc pas de migration.
 */
export const allowLinks = () => process.env.MESSAGE_ALLOW_LINKS === 'true'

const LINK_RE = new RegExp(
  [
    String.raw`(?:https?|ftp):\/\/`,
    String.raw`\bwww\.`,
    String.raw`\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|info|biz|fr|be|ch|ca|us|uk|de|es|it|ru|io|me|ly|gg|co|app|dev|xyz|top|link|click|tk|cc|tv|to|gl|ws|ai)\b`,
  ].join('|'),
  'i',
)

export const containsLink = (text: string) => LINK_RE.test(text)
