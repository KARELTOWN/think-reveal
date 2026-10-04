import { renderMail } from './mailTemplate'

/** Mail de notification groupé : jamais le contenu des messages, seulement leur nombre. */
export function buildNewMessagesMail(count: number, siteUrl: string) {
  const plural = count > 1
  const subject = plural ? `Tu as reçu ${count} nouveaux messages anonymes` : 'Tu as reçu un nouveau message anonyme'
  const content = renderMail({
    title: plural ? `${count} nouveaux messages anonymes` : 'Nouveau message anonyme',
    preheader: plural ? 'Des personnes viennent de t’écrire sur ThinkReveal.' : 'Quelqu’un vient de t’écrire sur ThinkReveal.',
    paragraphs: [
      plural
        ? `Tu as reçu ${count} nouveaux messages anonymes. Découvre ce qu’ils pensent, et partage ceux que tu veux en image.`
        : 'Quelqu’un vient de t’envoyer un message anonyme. Découvre ce qu’il pense, et partage-le en image si tu veux.',
    ],
    cta: { label: plural ? 'Lire mes messages' : 'Lire mon message', url: `${siteUrl.replace(/\/$/, '')}/messages` },
    footnote: 'Tu reçois ce mail parce que ton lien ThinkReveal a été utilisé. Les messages reçus à la suite sont regroupés dans un seul mail.',
  })
  return { subject, ...content }
}
