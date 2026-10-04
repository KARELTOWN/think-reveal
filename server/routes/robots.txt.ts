export default defineEventHandler((event) => {
  const site = useRuntimeConfig().public.siteUrl.replace(/\/$/, '')
  setHeader(event, 'content-type', 'text/plain; charset=utf-8')
  return ['User-agent: *', 'Allow: /', 'Disallow: /api/', 'Disallow: /auth/', 'Disallow: /messages', 'Disallow: /lien', 'Disallow: /pseudo', 'Disallow: /verify', '', `Sitemap: ${site}/sitemap.xml`, ''].join('\n')
})
