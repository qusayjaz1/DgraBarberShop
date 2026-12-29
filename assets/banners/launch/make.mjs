// Draws the launch pictures from the app's own heads, logo, colours and font.
// Run from the project folder: node assets/banners/launch/make.mjs   (needs Playwright; node 22.18 or newer)
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { drawHead, tileOf } from '../../../src/heads.ts'

const { chromium } = createRequire(import.meta.url)('playwright')
const font = s => `@font-face{font-family:'Rubik Variable';font-weight:300 900;src:url(data:font/woff2;base64,${readFileSync(`node_modules/@fontsource-variable/rubik/files/rubik-${s}-wght-normal.woff2`).toString('base64')})format('woff2');unicode-range:${{ latin: 'U+0000-00FF,U+2000-206F,U+20AA', arabic: 'U+0600-06FF', hebrew: 'U+0590-05FF' }[s]}}`
const css = ['latin', 'arabic', 'hebrew'].map(font).join('') + readFileSync('src/tokens.css', 'utf8') + `
*{margin:0;box-sizing:border-box}body{font-family:var(--font);color:var(--text);overflow:hidden}
.p{position:relative;display:grid;background:var(--shout);overflow:hidden}
.t{position:relative;overflow:hidden}.t svg{position:absolute;inset:10% 0 0;width:100%;height:90%}.t b{position:absolute;inset-block-start:.35em;inset-inline-start:.5em;font-weight:900;line-height:1}
h1{font-weight:900;line-height:1;color:var(--text-on-dark);text-wrap:balance}:lang(en) h1{letter-spacing:-.035em}:lang(ar) h1{line-height:1.25}:lang(he) h1{line-height:1.08}
p{color:var(--text-on-dark);font-weight:500;line-height:1.4}.b{justify-self:start;background:var(--btn-bg);color:var(--btn-text);font-weight:600;border-radius:var(--r-3)}
.t:not(.awake) :is(.eyes-open,.smile),.awake :is(.eyes-shut,.lips){display:none}
.w{display:block}.w svg{display:block;height:100%}.n{font-weight:800;color:var(--text-on-dark)}`

const word = readFileSync('assets/logo/fadeline-word.svg', 'utf8').replace(/#1a1c2e/g, '#fff')
const texts = {
  en: { h: 'Point at the cut you want', p: 'Pick a number, a barber and a time.', b: 'Book your chair', name: '' },
  ar: { h: 'أشِر إلى القصة التي تريدها', p: 'رقم القصة، ثم الحلاق، ثم الوقت.', b: 'احجز كرسيك', name: 'فيدلاين' },
  he: { h: 'מצביעים על התספורת שרוצים', p: 'מספר תספורת, ספר ושעה.', b: 'קביעת תור', name: 'פיידליין' },
}
const wall = ['fade', 'quiff', 'buzz', 'side', 'curls', 'beard', 'slick', 'bald', 'crop', 'afro', 'knot', 'full']
const tile = (art, n, size, awake) => `<div class="t${awake ? ' awake' : ''}" style="background:${tileOf(art)}"><b style="font-size:${size}px">${n}</b><svg viewBox="0 0 200 230" preserveAspectRatio="xMidYMax meet">${drawHead(art, 'g' + n)}</svg></div>`
const logo = (t, h) => t.name ? `<div class="n" style="font-size:${h * 1.15}px;line-height:1">${t.name}</div>` : `<div class="w" style="height:${h}px">${word}</div>`

const shapes = {
  // Instagram post: the wall is the message.
  'post-1080x1080': [1080, 1080, t => `<div class="p" style="width:1080px;height:1080px;grid-template:repeat(4,270px)/repeat(4,270px)">
    <div style="grid-area:1/1/4/4;padding:64px;display:grid;align-content:space-between">${logo(t, 48)}<h1 style="font-size:${t.name ? 112 : 124}px">${t.h}</h1><div class="b" style="font-size:36px;padding:24px 40px">${t.b}</div></div>
    ${[0, 4, 9].map((i, k) => `<div style="grid-area:${k + 1}/4;display:grid">${tile(wall[i], i + 1, 46)}</div>`).join('')}${[5, 2, 3, 10].map((i, k) => `<div style="grid-area:4/${k + 1};display:grid">${tile(wall[i], i + 1, 46)}</div>`).join('')}</div>`],
  // Instagram story: one chosen head. Words stay clear of the top and bottom 250px.
  'story-1080x1920': [1080, 1920, t => `<div class="p" style="width:1080px;height:1920px;grid-template-rows:1fr 860px"><div style="padding:250px 80px 56px;display:grid;align-content:space-between">${logo(t, 56)}<h1 style="font-size:${t.name ? 116 : 128}px">${t.h}</h1><div style="display:flex;gap:36px;align-items:center"><div class="b" style="font-size:42px;padding:28px 48px">${t.b}</div></div></div>
    <div style="display:grid;grid-template-columns:1fr 360px;grid-template-rows:1fr 1fr"><div style="grid-row:1/3;display:grid">${tile('fade', 1, 96, true)}</div>${tile('curls', 5, 64)}${tile('beard', 6, 64)}</div></div>`],
  // Facebook cover: phones cut the sides, so words stay in the middle.
  'cover-820x312': [820, 312, t => `<div class="p" style="width:820px;height:312px;grid-template-columns:135px 1fr 135px 135px"><div style="display:grid;grid-template-rows:1fr 1fr">${tile('quiff', 2, 22)}${tile('knot', 11, 22)}</div>
    <div style="padding:30px 32px;display:grid;align-content:space-between">${logo(t, 24)}<h1 style="font-size:${t.name ? 46 : 50}px">${t.h}</h1><p style="font-size:17px">${t.p}</p></div>
    <div style="display:grid;grid-template-rows:1fr 1fr">${tile('fade', 1, 22, true)}${tile('side', 4, 22)}</div><div style="display:grid;grid-template-rows:1fr 1fr">${tile('buzz', 3, 22)}${tile('full', 12, 22)}</div></div>`],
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
