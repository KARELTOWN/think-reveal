// Seules les pages publiques et stables sont indexées : l'accueil et les pages légales.
// Les pages des utilisateurs (/:username) et l'espace connecté restent en noindex (vie privée).
export default defineEventHandler((event) => {
  const site = useRuntimeConfig().public.siteUrl.replace(/\/$/, '')
  setHeader(event, 'content-type', 'application/xml; charset=utf-8')
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${site}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url><url><loc>${site}/confidentialite</loc><changefreq>yearly</changefreq><priority>0.3</priority></url><url><loc>${site}/conditions</loc><changefreq>yearly</changefreq><priority>0.3</priority></url></urlset>
`
})
