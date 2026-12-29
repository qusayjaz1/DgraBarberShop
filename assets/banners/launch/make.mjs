// Draws the launch pictures from the app's own heads, logo, colours and font.
// Run from the project folder: node assets/banners/launch/make.mjs   (needs Playwright; node 22.18 or newer)
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { drawHead, tileOf } from '../../../src/heads.ts'

const { chromium } = createRequire(import.meta.url)('playwright')
const font = s => `@font-face{font-family:'Rubik Variable';font-weight:300 900;src:url(data:font/woff2;base64,${readFileSync(`node_modules/@fontsource-variable/rubik/files/rubik-${s}-wght-normal.woff2`).toString('base64')})format('woff2');unicode-range:${{ latin: 'U+0000-00FF,U+2000-206F,U+20AA', arabic: 'U+0600-06FF', hebrew: 'U+0590-05FF' }[s]}}`
const css = ['latin', 'arabic', 'hebrew'].map(font).join('') + readFileSync('src/tokens.css', 'utf8') + `
*{margin:0;box-sizing:border-box}body{font-family:var(--font);color:var(--text);overflow:hidden}
.p{position:relative;overflow:hidden;background:linear-gradient(#eaf4fc,var(--wall));display:grid;gap:var(--g);padding:var(--g)}
.pole{position:absolute;inset-block:-30%;transform:rotate(13deg);overflow:hidden;background:repeating-linear-gradient(-34deg,var(--red) 0 calc(var(--s)*.31),var(--white) calc(var(--s)*.31) calc(var(--s)*.5),var(--pole-blue) calc(var(--s)*.5) calc(var(--s)*.81),var(--white) calc(var(--s)*.81) var(--s))}
.pole::after{content:'';position:absolute;inset:0;background:linear-gradient(90deg,rgb(26 28 46/.5),transparent 24%,rgb(255 255 255/.75) 31%,rgb(255 255 255/.12) 38%,transparent 60%,rgb(26 28 46/.42))}
.g{position:relative;background:var(--sheen),var(--glass);backdrop-filter:blur(var(--b)) saturate(1.5);box-shadow:var(--rim);border-radius:var(--r);display:grid}
.t{position:relative;overflow:hidden;border-radius:var(--q)}.t svg{position:absolute;inset:10% 0 0;width:100%;height:90%}.t b{position:absolute;z-index:3;inset-block-start:.35em;inset-inline-start:.5em;font-weight:900;line-height:1}
.t::after{content:'';position:absolute;inset:0;border-radius:inherit;background:linear-gradient(118deg,rgb(255 255 255/.55) 8%,rgb(255 255 255/.1) 30%,transparent 31%,transparent 68%,rgb(255 255 255/.16) 69%,transparent 84%);box-shadow:inset 0 2px 0 rgb(255 255 255/.9),inset 0 0 0 1px rgb(255 255 255/.35)}
h1{font-weight:900;line-height:1;text-wrap:balance}:lang(en) h1{letter-spacing:-.035em}:lang(ar) h1{line-height:1.25}:lang(he) h1{line-height:1.08}
p{font-weight:500;line-height:1.4}.b{justify-self:start;background:var(--btn-bg);color:var(--btn-text);font-weight:600;border-radius:calc(var(--q) * .8)}
.t:not(.awake) :is(.eyes-open,.smile),.awake :is(.eyes-shut,.lips){display:none}
.w{display:block}.w svg{display:block;height:100%}.n{font-weight:800}`

const word = readFileSync('assets/logo/fadeline-word.svg', 'utf8')
const texts = {
  en: { h: 'Point at the cut you want', p: 'Pick a number, a barber and a time.', b: 'Book your chair', name: '' },
  ar: { h: 'أشِر إلى القصة التي تريدها', p: 'رقم القصة، ثم الحلاق، ثم الوقت.', b: 'احجز كرسيك', name: 'فيدلاين' },
  he: { h: 'מצביעים על התספורת שרוצים', p: 'מספר תספורת, ספר ושעה.', b: 'קביעת תור', name: 'פיידליין' },
}
const wall = ['fade', 'quiff', 'buzz', 'side', 'curls', 'beard', 'slick', 'bald', 'crop', 'afro', 'knot', 'full']
const tile = (art, n, size, awake) => `<div class="t${awake ? ' awake' : ''}" style="background:${tileOf(art)}"><b style="font-size:${size}px">${n}</b><svg viewBox="0 0 200 230" preserveAspectRatio="xMidYMax meet">${drawHead(art, 'g' + n)}</svg></div>`
const logo = (t, h) => t.name ? `<div class="n" style="font-size:${h * 1.15}px;line-height:1">${t.name}</div>` : `<div class="w" style="height:${h}px">${word}</div>`

const pole = (left, width, stripe) => `<div class="pole" style="left:${left}px;width:${width}px;--s:${stripe}px"></div>`
const shapes = {
  // Instagram post: the words on one sheet, the pole showing between it and the mirror.
  'post-1080x1080': [1080, 1080, t => `<div class="p" style="width:1080px;height:1080px;grid-template:1fr 296px/1fr 296px;--g:28px;--r:56px;--q:34px;--b:26px">${pole(t.name ? 270 : 470, 330, 330)}
    <div class="g" style="padding:56px;align-content:space-between">${logo(t, 48)}<h1 style="font-size:${t.name === 'فيدلاين' ? 94 : t.name ? 108 : 118}px">${t.h}</h1><div class="b" style="font-size:36px;padding:24px 40px">${t.b}</div></div>
    <div class="g" style="padding:14px;gap:14px">${[0, 4].map(i => tile(wall[i], i + 1, 46, i === 0)).join('')}</div>
    <div class="g" style="grid-column:1/3;padding:14px;gap:14px;grid-template-columns:repeat(4,1fr)">${[5, 2, 3, 10].map(i => tile(wall[i], i + 1, 46)).join('')}</div></div>`],
  // Instagram story: one chosen head. Words stay clear of the top and bottom 250px.
  'story-1080x1920': [1080, 1920, t => `<div class="p" style="width:1080px;height:1920px;padding:250px 44px;grid-template-rows:auto 1fr;--g:32px;--r:64px;--q:42px;--b:30px">${pole(t.name ? 190 : 480, 400, 400)}
    <div class="g" style="padding:64px;gap:52px">${logo(t, 56)}<h1 style="font-size:${t.name ? 116 : 128}px">${t.h}</h1><div class="b" style="font-size:42px;padding:28px 48px">${t.b}</div></div>
    <div class="g" style="padding:18px;gap:18px;grid-template:1fr 1fr/1fr 330px"><div style="grid-row:1/3;display:grid">${tile('fade', 1, 96, true)}</div>${tile('curls', 5, 64)}${tile('beard', 6, 64)}</div></div>`],
  // Facebook cover: phones cut the sides, so words stay in the middle.
  'cover-820x312': [820, 312, t => `<div class="p" style="width:820px;height:312px;grid-template-columns:132px 1fr 256px;--g:12px;--r:26px;--q:18px;--b:14px">${pole(t.name ? 330 : 400, 120, 120)}
    <div class="g" style="padding:7px;gap:7px">${tile('quiff', 2, 20)}${tile('knot', 11, 20)}</div>
    <div class="g" style="padding:26px 28px;align-content:space-between">${logo(t, 22)}<h1 style="font-size:${t.name ? 41 : 44}px">${t.h}</h1><p style="font-size:16px">${t.p}</p></div>
    <div class="g" style="padding:7px;gap:7px;grid-template:1fr 1fr/1fr 1fr">${tile('fade', 1, 20, true)}${tile('buzz', 3, 20)}${tile('side', 4, 20)}${tile('full', 12, 20)}</div></div>`],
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
