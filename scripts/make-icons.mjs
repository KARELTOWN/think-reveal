import sharp from 'sharp'
const L = '<path d="M9.5 26H20.5M15 26V46M26 26V46M37 26V46M26 36H37M43 46V26H48.5a5 5 0 0 1 0 10H43M48.5 36L53.5 46" fill="none" stroke="#fff" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>'
const rounded = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="18" fill="#5B3DF5"/>' + L + '<circle cx="52" cy="12" r="5" fill="#FFD84D"/></svg>'
// Maskable : fond plein écran, logo dans la zone de sécurité (80 %).
const maskable = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#5B3DF5"/><g transform="translate(6.4 6.4) scale(.8)">' + L + '<circle cx="52" cy="12" r="5" fill="#FFD84D"/></g></svg>'
const out = (name, svg, size) => sharp(Buffer.from(svg), { density: 600 }).resize(size, size).png().toFile('public/icons/' + name)
await Promise.all([
  out('icon-192.png', rounded, 192),
  out('icon-512.png', rounded, 512),
  out('maskable-512.png', maskable, 512),
  out('apple-touch-icon.png', maskable, 180),
])
