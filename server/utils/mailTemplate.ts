/**
 * Gabarit unique pour tous les mails ThinkReveal (HTML en tableaux + styles en ligne,
 * compatible Gmail / Outlook / Apple Mail) et sa version texte.
 */
export interface MailContent {
  /** Titre affiché en haut du mail. */
  title: string
  /** Texte d'aperçu dans la boîte de réception. */
  preheader?: string
  /** Paragraphes (texte brut). */
  paragraphs: string[]
  /** Code à mettre en avant (ex. code de connexion). */
  code?: string
  /** Bouton d'action. */
  cta?: { label: string; url: string }
  /** Petit texte de bas de page. */
  footnote?: string
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function renderMail(c: MailContent, siteUrl = process.env.NUXT_PUBLIC_SITE_URL || 'http://localhost:3000') {
  const font = "'DM Sans',Helvetica,Arial,sans-serif"
  const display = "'Bricolage Grotesque','DM Sans',Helvetica,Arial,sans-serif"
  const paragraphs = c.paragraphs
    .map((p) => `<p style="margin:0 0 16px;font:400 16px/1.55 ${font};color:#17142B">${esc(p)}</p>`)
    .join('')
  const code = c.code
    ? `<div style="margin:8px 0 24px;padding:18px 0;text-align:center;background:#F7F5FF;border:1.5px solid #E3DFF5;border-radius:16px;font:800 36px/1 ${display};letter-spacing:10px;color:#5B3DF5">${esc(c.code)}</div>`
    : ''
  const cta = c.cta
    ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:8px 0 24px"><tr><td style="background:#5B3DF5;border-radius:14px"><a href="${esc(c.cta.url)}" style="display:inline-block;padding:15px 28px;font:700 16px ${font};color:#ffffff;text-decoration:none">${esc(c.cta.label)}</a></td></tr></table>`
    : ''
  const html = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(c.title)}</title></head>
<body style="margin:0;padding:0;background:#F7F5FF">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(c.preheader ?? c.title)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F7F5FF"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px">
<tr><td style="padding:0 4px 20px"><table role="presentation" cellspacing="0" cellpadding="0"><tr>
<td style="background:#5B3DF5;border-radius:12px;width:44px;height:44px;text-align:center;font:800 15px ${display};color:#ffffff;letter-spacing:.5px">THR</td>
<td style="padding-left:10px;font:800 20px ${display};color:#17142B">ThinkReveal</td></tr></table></td></tr>
<tr><td style="background:#ffffff;border:1.5px solid #E3DFF5;border-radius:24px;padding:32px 28px">
<h1 style="margin:0 0 16px;font:800 26px/1.2 ${display};color:#17142B">${esc(c.title)}</h1>
${paragraphs}${code}${cta}
${c.footnote ? `<p style="margin:0;font:400 13px/1.5 ${font};color:#5E5A73">${esc(c.footnote)}</p>` : ''}
</td></tr>
<tr><td style="padding:20px 8px;text-align:center;font:400 12px/1.5 ${font};color:#5E5A73">ThinkReveal · Ce qu'ils pensent est révélé<br><a href="${esc(siteUrl)}" style="color:#4A2FD4;text-decoration:none">${esc(siteUrl.replace(/^https?:\/\//, ''))}</a></td></tr>
</table></td></tr></table></body></html>`

  const text = [
    c.title,
    '',
    ...c.paragraphs.flatMap((p) => [p, '']),
    ...(c.code ? [c.code, ''] : []),
    ...(c.cta ? [`${c.cta.label} : ${c.cta.url}`, ''] : []),
    ...(c.footnote ? [c.footnote, ''] : []),
    "ThinkReveal · Ce qu'ils pensent est révélé",
  ].join('\n')

  return { html, text }
}
