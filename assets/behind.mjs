// Draws what stands behind the clouds: the face from the logo, scissors and a comb, a little out of focus. node assets/behind.mjs src/sky/
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
const { chromium } = createRequire(import.meta.url)('playwright')
const out = process.argv[2] ?? 'src/sky/', face = /const HEAD = '([^']+)'/.exec(readFileSync('src/logo.tsx', 'utf8'))[1]
const fills = `<linearGradient id="s" x1="0" x2="1"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#d5d8ea"/><stop offset=".55" stop-color="#8f8fb8"/><stop offset="1" stop-color="#eceaf6"/></linearGradient><linearGradient id="r" x2=".6" y2="1"><stop offset="0" stop-color="#f2694f"/><stop offset="1" stop-color="#b82a18"/></linearGradient><linearGradient id="p" x2=".5" y2="1"><stop offset="0" stop-color="#9c8dce"/><stop offset="1" stop-color="#8072c0"/></linearGradient><linearGradient id="b" x2="0" y2="1"><stop offset="0" stop-color="#8cc6f5"/><stop offset="1" stop-color="#3f86cb"/></linearGradient>`
const half = `<path d="M196 332 L214 40 Q222 14 232 44 L232 330 Z" fill="url(#s)"/><path d="M196 326h36l14 70q8 34-8 60l-26 6q-18-60-16-136z" fill="url(#s)"/><g transform="translate(428 0) scale(-1 1)"><path fill-rule="evenodd" d="M252 440c40 0 62 32 62 74s-26 78-62 78-58-34-58-76 20-76 58-76zm2 34c-20 0-28 18-28 42s10 42 28 42 28-20 28-44-10-40-28-40z" fill="url(#r)"/></g>`
const art = {
  face: ['44 12 168 232', 2.2, `<path fill="url(#p)" fill-rule="evenodd" d="${face}"/>`],
  scissors: ['-40 0 510 640', .8, `<g transform="rotate(20 214 330)">${half}</g><g transform="translate(428 0) scale(-1 1) rotate(20 214 330)">${half}</g><circle cx="214" cy="330" r="15" fill="#fff"/><circle cx="214" cy="330" r="7" fill="#8f8fb8"/>`],
  comb: ['0 0 170 640', .8, `<path d="M20 34Q20 10 46 10H62V630H46Q20 630 20 606Z" fill="url(#b)"/>${Array.from({ length: 30 }, (_, k) => `<rect x="56" y="${30 + k * 19.6}" width="96" height="10" rx="5" fill="url(#b)"/>`).join('')}<rect x="28" y="30" width="7" height="580" rx="3.5" fill="#fff" opacity=".45"/>`],
}
const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 1200, height: 1400 } })
for (const [name, [box, scale, body]] of Object.entries(art)) {
  const [, , w, h] = box.split(' ').map(Number), W = Math.round(w * scale), H = Math.round(h * scale), pad = 24
  await page.setContent(`<style>*{margin:0}svg{display:block;filter:blur(4px)}</style><div style="padding:${pad}px;width:max-content"><svg width="${W}" height="${H}" viewBox="${box}"><defs>${fills}</defs>${body}</svg></div>`)
  const png = await page.locator('div').screenshot({ omitBackground: true })
  const url = await page.evaluate(async src => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL('image/webp', .8) }, 'data:image/png;base64,' + png.toString('base64'))
  const file = Buffer.from(url.split(',')[1], 'base64'); writeFileSync(`${out}${name}.webp`, file); console.log(name, W + pad * 2, H + pad * 2, file.length)
}
await b.close()
