/**
 * Politique CSP. 'unsafe-inline' reste nécessaire côté scripts : Nuxt injecte un script inline
 * (window.__NUXT__) dans chaque page rendue. Le JSON-LD (type application/ld+json) n'est pas exécuté
 * et n'est donc pas concerné par script-src.
 */
export function buildCsp(dev: boolean) {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob:",
    `connect-src 'self' https://challenges.cloudflare.com${dev ? ' ws: wss:' : ''}`,
    "frame-src https://challenges.cloudflare.com",  // widget Cloudflare Turnstile
    "manifest-src 'self'",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ')
}

export default defineEventHandler((event) => {
  const dev = process.env.NODE_ENV !== 'production'
  const h = (name: string, value: string) => setResponseHeader(event, name, value)
  h('Content-Security-Policy', buildCsp(dev))
  h('X-Content-Type-Options', 'nosniff')
  h('Referrer-Policy', 'strict-origin-when-cross-origin')
  h('X-Frame-Options', 'DENY')
  h('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()')
  if (!dev) h('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
})
