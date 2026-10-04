import sharp from 'sharp'
const LET = '<path d="M9.5 26H20.5M15 26V46M26 26V46M37 26V46M26 36H37M43 46V26H48.5a5 5 0 0 1 0 10H43M48.5 36L53.5 46" fill="none" stroke="#fff" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>'
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<rect width="1200" height="630" fill="#5B3DF5"/>
<g transform="translate(90 90) scale(3.2)"><rect width="64" height="64" rx="18" fill="#17142B"/>${LET}<circle cx="52" cy="12" r="5" fill="#FFD84D"/></g>
<text x="330" y="205" font-family="DejaVu Sans, Arial, sans-serif" font-weight="700" font-size="104" fill="#fff">ThinkReveal</text>
<text x="330" y="262" font-family="DejaVu Sans, Arial, sans-serif" font-size="34" fill="#fff" opacity=".85">THR · messages anonymes réels</text>
<text x="90" y="450" font-family="DejaVu Sans, Arial, sans-serif" font-weight="700" font-size="80" fill="#fff">Ce qu'ils pensent</text>
<text x="90" y="545" font-family="DejaVu Sans, Arial, sans-serif" font-weight="700" font-size="80" fill="#FFD84D">est révélé.</text>
</svg>`
await sharp(Buffer.from(svg)).png().toFile('public/og-image.png')
