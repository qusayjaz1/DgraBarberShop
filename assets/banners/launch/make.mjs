// Draws the launch pictures from the app's own heads, sky, logo, colours and font.
// Run from the project folder: node assets/banners/launch/make.mjs   (needs Playwright; node 22.18 or newer)
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tileOf } from '../../../src/heads.ts'

const { chromium } = createRequire(import.meta.url)('playwright')
const font = s => `@font-face{font-family:'Rubik Variable';font-weight:300 900;src:url(data:font/woff2;base64,${readFileSync(`node_modules/@fontsource-variable/rubik/files/rubik-${s}-wght-normal.woff2`).toString('base64')})format('woff2');unicode-range:${{ latin: 'U+0000-00FF,U+2000-206F,U+20AA', arabic: 'U+0600-06FF', hebrew: 'U+0590-05FF' }[s]}}`
const picture = f => `data:image/webp;base64,${readFileSync(`src/${f}.webp`).toString('base64')}`
const css = ['latin', 'arabic', 'hebrew'].map(font).join('') + readFileSync('src/tokens.css', 'utf8') + `
*{margin:0;box-sizing:border-box}body{font-family:var(--font);color:var(--text);overflow:hidden}
.p{position:relative;overflow:hidden;background:var(--air);display:grid;gap:var(--g);padding:var(--g)}
.cloud{position:absolute;height:auto}
.pole{position:absolute;inset-block:-12%;transform:rotate(9deg);background:repeating-linear-gradient(-34deg,var(--pole-red) 0 calc(var(--s)*.29),var(--pole-cream) calc(var(--s)*.305) calc(var(--s)*.5),var(--pole-deep) calc(var(--s)*.515) calc(var(--s)*.79),var(--pole-cream) calc(var(--s)*.805) var(--s));box-shadow:0 0 calc(var(--s)*.7) rgb(255 178 112/.45)}
.pole::after{content:'';position:absolute;inset:0;background:linear-gradient(90deg,transparent 13%,rgb(255 255 255/.6) 17%,rgb(255 255 255/.08) 22%,transparent 26% 84%,rgb(150 190 255/.4) 90%,transparent 94%),linear-gradient(90deg,rgb(13 16 36/.82),rgb(13 16 36/.3) 17%,transparent 46%,rgb(13 16 36/.3) 80%,rgb(13 16 36/.86))}
.g{position:relative;background:var(--sheen),var(--glass);backdrop-filter:blur(var(--b)) saturate(1.5);box-shadow:var(--rim);border-radius:var(--r);display:grid}
.t{position:relative;overflow:hidden;border-radius:var(--q)}.t img{position:absolute;inset:4% -4% 0;width:108%;height:96%;object-fit:contain;object-position:bottom}.t b{position:absolute;z-index:3;inset-block-start:.35em;inset-inline-start:.5em;font-weight:900;line-height:1;text-shadow:0 1px 10px rgb(0 0 0/.4)}
.t::after{content:'';position:absolute;inset:0;border-radius:inherit;background:linear-gradient(118deg,rgb(255 255 255/.16) 8%,rgb(255 255 255/.03) 30%,transparent 31%);box-shadow:inset 0 1px 0 rgb(255 232 198/.45),inset 0 0 0 1px rgb(255 255 255/.1)}
h1{font-weight:900;line-height:1;text-wrap:balance}:lang(en) h1{letter-spacing:-.035em}:lang(ar) h1{line-height:1.25}:lang(he) h1{line-height:1.08}
p{font-weight:500;line-height:1.4}.b{justify-self:start;background:var(--btn-bg);color:var(--btn-text);font-weight:600;border-radius:calc(var(--q) * .8)}
.w{display:block}.w svg{display:block;height:100%}.n{font-weight:800}`

const word = readFileSync('assets/logo/fadeline-word.svg', 'utf8').replaceAll('#1a1c2e', '#fff6ea')
const texts = {
  en: { h: 'Point at the cut you want', p: 'Pick a number, a barber and a time.', b: 'Book your chair', name: '' },
  ar: { h: 'أشِر إلى القصة التي تريدها', p: 'رقم القصة، ثم الحلاق، ثم الوقت.', b: 'احجز كرسيك', name: 'فيدلاين' },
  he: { h: 'מצביעים על התספורת שרוצים', p: 'מספר תספורת, ספר ושעה.', b: 'קביעת תור', name: 'פיידליין' },
}
const wall = ['fade', 'quiff', 'buzz', 'side', 'curls', 'beard', 'slick', 'bald', 'crop', 'afro', 'knot', 'full']
const tile = (art, n, size) => `<div class="t" style="background:${tileOf(art)}"><b style="font-size:${size}px">${n}</b><img src="${picture(`pictures/${art}@2`)}"></div>`
const logo = (t, h) => t.name ? `<div class="n" style="font-size:${h * 1.15}px;line-height:1">${t.name}</div>` : `<div class="w" style="height:${h}px">${word}</div>`

const pole = (left, width, stripe) => `<img class="cloud" src="${picture('sky/cloud-1')}" style="width:${width * 2.2}px;left:${left - width * 1.6}px;top:-2%"><img class="cloud" src="${picture('sky/cloud-2')}" style="width:${width * 2.4}px;left:${left + width * .2}px;bottom:18%"><div class="pole" style="left:${left}px;width:${width}px;--s:${stripe}px"></div>`
const shapes = {
  // Instagram post: the words on one sheet, the pole showing between it and the mirror.
  'post-1080x1080': [1080, 1080, t => `<div class="p" style="width:1080px;height:1080px;grid-template:1fr 296px/1fr 296px;--g:28px;--r:56px;--q:34px;--b:26px">${pole(t.name ? 270 : 470, 330, 330)}
    <div class="g" style="padding:56px;align-content:space-between">${logo(t, 48)}<h1 style="font-size:${t.name === 'فيدلاين' ? 94 : t.name ? 108 : 118}px">${t.h}</h1><div class="b" style="font-size:36px;padding:24px 40px">${t.b}</div></div>
    <div class="g" style="padding:14px;gap:14px">${[0, 4].map(i => tile(wall[i], i + 1, 46)).join('')}</div>
    <div class="g" style="grid-column:1/3;padding:14px;gap:14px;grid-template-columns:repeat(4,1fr)">${[5, 2, 3, 10].map(i => tile(wall[i], i + 1, 46)).join('')}</div></div>`],
  // Instagram story: one chosen head. Words stay clear of the top and bottom 250px.
  'story-1080x1920': [1080, 1920, t => `<div class="p" style="width:1080px;height:1920px;padding:250px 44px;grid-template-rows:auto 1fr;--g:32px;--r:64px;--q:42px;--b:30px">${pole(t.name ? 190 : 480, 400, 400)}
    <div class="g" style="padding:64px;gap:52px">${logo(t, 56)}<h1 style="font-size:${t.name ? 116 : 128}px">${t.h}</h1><div class="b" style="font-size:42px;padding:28px 48px">${t.b}</div></div>
    <div class="g" style="padding:18px;gap:18px;grid-template:1fr 1fr/1fr 330px"><div style="grid-row:1/3;display:grid">${tile('fade', 1, 96)}</div>${tile('curls', 5, 64)}${tile('beard', 6, 64)}</div></div>`],
  // Facebook cover: phones cut the sides, so words stay in the middle.
  'cover-820x312': [820, 312, t => `<div class="p" style="width:820px;height:312px;grid-template-columns:132px 1fr 256px;--g:12px;--r:26px;--q:18px;--b:14px">${pole(t.name ? 330 : 400, 120, 120)}
    <div class="g" style="padding:7px;gap:7px">${tile('quiff', 2, 20)}${tile('knot', 11, 20)}</div>
    <div class="g" style="padding:26px 28px;align-content:space-between">${logo(t, 22)}<h1 style="font-size:${t.name ? 41 : 44}px">${t.h}</h1><p style="font-size:16px">${t.p}</p></div>
    <div class="g" style="padding:7px;gap:7px;grid-template:1fr 1fr/1fr 1fr">${tile('fade', 1, 20)}${tile('buzz', 3, 20)}${tile('side', 4, 20)}${tile('full', 12, 20)}</div></div>`],
}

const browser = await chromium.launch()
await Promise.all(Object.entries(shapes).map(async ([shape, [width, height, draw]]) => {
  // The cover is saved at twice its size, or Facebook shows it soft.
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: width < 1000 ? 2 : 1 })
  for (const [lang, t] of Object.entries(texts)) {
    await page.setContent(`<!doctype html><html lang="${lang}" dir="${lang === 'en' ? 'ltr' : 'rtl'}"><style>${css}</style><body>${draw(t)}</body></html>`)
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: `assets/banners/launch/${shape}-${lang}.png` })
  }
}))
await browser.close()
