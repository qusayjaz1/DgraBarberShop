// Draws the app icon. Run from the project folder: node assets/logo/make-icon.mjs   (needs Playwright)
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
const full = /<path fill="#1a1c2e"[^>]*\/>/.exec(readFileSync('assets/logo/fadeline-mark.svg', 'utf8'))[0]
// Fewer, thicker bars for the browser tab, where the full mark would blur.
const small = '<path fill="#1a1c2e" fill-rule="evenodd" d="M52 108V84C52 40 86 20 134 20C182 20 204 44 204 84V108H176V88C150 92 110 90 92 74C88 82 84 86 80 88V108Z M52 118H80V136H52Z M176 118H204V136H176Z M52 148H80C84 176 96 180 112 176C122 173 134 173 144 176C160 180 172 176 176 148H204V172C204 212 172 236 128 236C84 236 52 212 52 172Z M104 194V204H152V194Z"/>'
// Frosted pole stripes drawn as one repeating gradient, so the icon needs no blur filter; the mark stays flat ink.
const draw = (mark, scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><title>Fadeline</title><defs><linearGradient id="p" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="100" y2="150" spreadMethod="repeat"><stop offset="0" stop-color="#ff9d8c"/><stop offset=".14" stop-color="#ff9d8c"/><stop offset=".34" stop-color="#fff6f4"/><stop offset=".46" stop-color="#f1f9ff"/><stop offset=".62" stop-color="#8fcbf7"/><stop offset=".74" stop-color="#8fcbf7"/><stop offset=".9" stop-color="#f6fbff"/><stop offset="1" stop-color="#ff9d8c"/></linearGradient><linearGradient id="s" x1="0" y1="0" x2=".6" y2=".8"><stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><path fill="url(#p)" d="M0 0H256V256H0Z"/><path fill="#fff" fill-opacity=".2" d="M0 0H256V256H0Z"/><path fill="url(#s)" d="M0 0H256V256H0Z"/><g transform="translate(${128 - 128 * scale} ${128 - 128 * scale}) scale(${scale})">${mark}</g></svg>\n`
const svg = draw(full, .76)
writeFileSync('public/icon.svg', draw(small, .94))
const b = await chromium.launch()
await Promise.all([180, 192, 512].map(async n => { const p = await b.newPage({ viewport: { width: n, height: n } }); await p.setContent(`<body style="margin:0">${svg.replace('<svg', `<svg width="${n}" height="${n}" style="display:block"`)}`); await p.screenshot({ path: `public/icon-${n}.png` }) }))
await b.close()
