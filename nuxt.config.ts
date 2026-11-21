export default defineNuxtConfig({
  modules: ['nuxt-auth-utils', '@vite-pwa/nuxt', '@nuxt/icon'],
  // Icônes 100 % locales : collections lucide et simple-icons lues depuis node_modules (jamais le CDN ni l'API Iconify).
  // Les icônes utilisées dans les composants sont embarquées dans le bundle client (scan) ; le reste est servi par l'app elle-même.
  icon: {
    provider: 'server',
    fallbackToApi: false,
    serverBundle: { collections: ['lucide', 'simple-icons'] },
    clientBundle: { scan: true, sizeLimitKb: 256 },
  },
  compatibilityDate: '2026-10-01',
  devtools: { enabled: false },
  css: ['~/assets/css/main.css'],
  runtimeConfig: {
    // Clé secrète Turnstile : serveur uniquement (jamais dans public). Lue via TURNSTILE_SECRET_KEY (server/utils/turnstile.ts).
    turnstileSecretKey: '',
    // Session : cookie de connexion valable 7 jours, puis déconnexion (il faut redemander un code).
    session: { maxAge: 60 * 60 * 24 * 7, cookie: { sameSite: 'lax', httpOnly: true, secure: process.env.NODE_ENV === 'production' } },
    public: {
      siteUrl: process.env.NUXT_PUBLIC_SITE_URL || 'http://localhost:3000',
      siteName: 'ThinkReveal',
      slogan: "Ce qu'ils pensent est révélé",
      // Clé de site Turnstile (publique). Surcharge : NUXT_PUBLIC_TURNSTILE_SITE_KEY.
      turnstileSiteKey: '',
      // Identité de l'éditeur et contact, affichés dans les pages légales (à renseigner dans l'environnement).
      publisherName: process.env.NUXT_PUBLIC_PUBLISHER_NAME || '',
      contactEmail: process.env.NUXT_PUBLIC_CONTACT_EMAIL || '',
    },
  },
  pwa: {
    registerType: 'autoUpdate',
    manifest: {
      name: 'ThinkReveal',
      short_name: 'THR',
      description: "Ce qu'ils pensent est révélé : reçois de vrais messages anonymes.",
      lang: 'fr',
      start_url: '/messages',
      scope: '/',
      display: 'standalone',
      orientation: 'portrait',
      background_color: '#F7F5FF',
      theme_color: '#5B3DF5',
      icons: [
        { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
      shortcuts: [{ name: 'Mon lien', url: '/lien' }],
    },
    workbox: {
      // Pages rendues côté serveur et API : toujours le réseau (sessions, messages privés).
      navigateFallback: undefined,
      globPatterns: ['**/*.{js,css,svg,png,woff2}'],
      runtimeCaching: [
        { urlPattern: ({ url }: { url: URL }) => url.origin === 'https://fonts.gstatic.com', handler: 'CacheFirst', options: { cacheName: 'fonts', expiration: { maxEntries: 20 } } },
      ],
    },
    client: { installPrompt: true },
    devOptions: { enabled: false },
  },
  app: {
    head: {
      htmlAttrs: { lang: 'fr' },
      titleTemplate: '%s · ThinkReveal',
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        { rel: 'apple-touch-icon', href: '/icons/apple-touch-icon.png' },
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@600;700;800&family=DM+Sans:wght@400;500;700&display=swap',
        },
      ],
      meta: [
        { name: 'theme-color', content: '#5B3DF5' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-title', content: 'ThinkReveal' },
      ],
    },
  },
})
