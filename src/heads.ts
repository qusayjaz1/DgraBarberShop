import type { Art } from '../shared/cuts.ts'
import type { FadeHeight } from '../shared/types.ts'

/* The haircut poster, drawn in flat shapes on a 200 by 230 field. Everything here is fixed artwork: no text from people goes in. */
const INK = '#1a1c2e', WHITE = '#fff', RED = '#d93a22', YELLOW = '#ffc531', SKY = '#a9d3f5', PINK = '#f4a7b0', MINT = '#7fc8a9'
const SKIN = { light: ['#f0c0a0', '#d89c7a'], tan: ['#e2a27c', '#c98460'], olive: ['#c98460', '#ac6a49'], brown: ['#8d5638', '#70412a'], deep: ['#70412a', '#55301e'] }

const full = (h: string) => `<path d="M50 104V124Q50 160 76 178Q100 192 124 178Q150 160 150 124V104L142 124Q134 138 118 138Q100 134 82 138Q66 138 58 124Z" fill="${h}"/>`
const stub = (h: string) => `<g opacity=".32">${full(h)}</g>`
const tash = (h: string) => `<path d="M74 146Q88 134 100 140Q112 134 126 146Q112 148 100 146Q88 148 74 146Z" fill="${h}"/>`
const shine = (d: string, c = '#4a4e70') => `<path d="${d}" stroke="${c}" stroke-width="3.4" fill="none" stroke-linecap="round"/>`
/** The sides carry the fade: solid until `from`, skin by the ear. */
const sides = (h: string, id: string, fade: FadeHeight | '', plain: number) => {
  const d = 'M49 112V74Q52 52 70 46L64 84L57 90V112Z M151 112V74Q148 52 130 46L136 84L143 90V112Z'
  if (!fade) return `<path d="${d}" fill="${h}" opacity="${plain}"/>`
  // Tucked in to the head's own outline, so the skin that shows through reads as skin.
  const close = 'M51 112V84Q51 60 68 46L64 84L58 90V112Z M149 112V84Q149 60 132 46L136 84L142 90V112Z', [from, to] = { low: [.7, 1], mid: [.4, .72], high: [.08, .38] }[fade]
  return `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="${from}" stop-color="${h}"/><stop offset="${to}" stop-color="${h}" stop-opacity="0"/></linearGradient><path d="${close}" fill="url(#${id})"/>`
}

interface Look { skin: keyof typeof SKIN; hair: string; tile: string; shirt: string; side: number; top: (h: string) => string; beard?: (h: string) => string; /** Has no sides to fade. */ solid?: boolean }
const looks: Record<Art, Look> = {
  fade: { skin: 'tan', hair: INK, tile: YELLOW, shirt: RED, side: .35, top: h => `<path d="M54 78Q52 34 84 24Q120 10 142 34Q150 50 146 78Q140 60 122 60Q90 64 66 58Q56 64 54 78Z" fill="${h}"/>` },
  quiff: { skin: 'light', hair: '#6b3a22', tile: SKY, shirt: INK, side: .8, top: h => `<path d="M52 82Q40 34 78 22Q110 -4 148 16Q164 30 148 82Q146 62 132 54Q92 62 62 56Q54 66 52 82Z" fill="${h}"/>` + shine('M76 48Q100 18 142 22M92 52Q112 34 146 36', '#a5623f') },
  buzz: { skin: 'brown', hair: INK, tile: PINK, shirt: WHITE, side: 0, solid: true, top: h => `<path d="M49 100Q44 30 100 30Q156 30 151 100L144 84Q138 62 122 60H78Q62 62 56 84Z" fill="${h}" opacity=".78"/>`, beard: stub },
  side: { skin: 'light', hair: '#c98a2e', tile: MINT, shirt: RED, side: 1, top: h => `<path d="M50 88Q42 28 98 24Q160 22 150 88Q146 66 134 62Q96 62 78 44Q72 60 58 66Q52 74 50 88Z" fill="${h}"/>` + shine('M78 44Q82 32 92 26', '#8b5c17'), beard: () => tash('#a86f1f') },
  curls: { skin: 'olive', hair: INK, tile: WHITE, shirt: SKY, side: .5, top: h => [[62, 54, 17], [80, 36, 19], [104, 28, 20], [128, 38, 19], [143, 58, 16], [72, 58, 14], [96, 50, 17], [120, 54, 15], [136, 70, 10], [60, 72, 10]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${h}"/>`).join('') + shine('M78 34q8-8 16 0M104 30q8-8 16 2M88 52q8-8 16 0M124 50q7-6 13 2') },
  beard: { skin: 'tan', hair: '#7a2f16', tile: YELLOW, shirt: WHITE, side: 1, top: h => `<path d="M50 84Q44 26 100 26Q156 26 150 84Q142 58 120 56Q84 60 70 54Q56 62 50 84Z" fill="${h}"/>`, beard: h => full(h) + tash(h) },
  slick: { skin: 'olive', hair: INK, tile: SKY, shirt: RED, side: 1, top: h => `<path d="M50 80Q48 26 100 24Q152 26 150 80Q138 50 100 50Q62 50 50 80Z" fill="${h}"/>` + shine('M72 52Q76 36 86 30M92 49Q94 34 100 28M112 50Q112 36 112 29M130 56Q128 42 122 32'), beard: stub },
  bald: { skin: 'light', hair: '#4a4f58', tile: MINT, shirt: WHITE, side: 0, solid: true, top: () => `<path d="M72 62Q84 48 104 48" stroke="#fff" stroke-width="7" opacity=".55" fill="none" stroke-linecap="round"/>`, beard: full },
  crop: { skin: 'tan', hair: '#5a4632', tile: WHITE, shirt: MINT, side: .45, top: h => `<path d="M52 84Q46 34 84 24Q124 14 146 38Q154 56 148 84L141 66L131 75L122 65L111 74L101 65L90 74L80 65L70 74L61 66Z" fill="${h}"/>` + shine('M74 46Q80 36 90 33M100 42Q106 32 116 31M124 48Q128 40 136 42', '#8a7156') },
  afro: { skin: 'deep', hair: INK, tile: YELLOW, shirt: INK, side: 0, solid: true, top: h => `<path d="M46 98Q20 60 48 28Q100 -14 152 28Q180 60 154 98L146 82Q140 62 122 60H78Q60 62 54 82Z" fill="${h}"/>` },
  knot: { skin: 'tan', hair: '#4a2a1a', tile: PINK, shirt: INK, side: 1, top: h => `<ellipse cx="100" cy="17" rx="21" ry="16" fill="${h}"/><path d="M50 86Q44 30 100 28Q156 30 150 86Q144 56 100 48Q56 56 50 86Z" fill="${h}"/>` + shine('M66 58Q76 40 94 34M134 58Q124 40 106 34M100 44V34M88 16Q100 8 112 16', '#85533a'), beard: stub },
  full: { skin: 'brown', hair: INK, tile: MINT, shirt: YELLOW, side: .35, top: h => `<path d="M53 76Q52 36 82 29Q120 20 142 38Q150 52 147 76L143 61Q100 55 57 61Z" fill="${h}"/>`, beard: h => full(h) + tash(h) },
}

export const lookOf = (art: string) => looks[art as Art] ?? looks.fade
export const tileOf = (art: string) => lookOf(art).tile
export const canFade = (art: string) => !lookOf(art).solid

/** `id` must be unique on the page; it names the gradient that draws the fade. */
export function drawHead(art: string, id: string, fade: FadeHeight | '' = '', shirt = lookOf(art).shirt): string {
  const l = lookOf(art), [skin, shade] = SKIN[l.skin], h = l.hair, line = (d: string, w: number, c: string) => `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`, lips = l.beard && l.beard !== stub ? '#f2c6b4' : l.skin === 'deep' || l.skin === 'brown' ? '#f2c6b4' : INK
  return `<path d="M72 150V196Q30 204 14 230H186Q170 204 128 196V150Z" fill="${shade}"/><path d="M14 230Q30 205 72 196Q100 222 128 196Q170 205 186 230Z" fill="${shirt}"/><ellipse cx="47" cy="112" rx="10" ry="16" fill="${shade}"/><ellipse cx="153" cy="112" rx="10" ry="16" fill="${shade}"/><path d="M50 84Q50 40 100 40Q150 40 150 84V122Q148 158 124 174Q100 188 76 174Q52 158 50 122Z" fill="${skin}"/>`
    + `<g class="brows">${line('M66 97Q77 89 89 96M111 96Q123 89 134 97', 5.5, h)}</g><g class="eyes-shut">${line('M70 109Q78 103 87 109M113 109Q122 103 130 109', 3.6, INK)}</g><g class="eyes-open"><ellipse cx="78" cy="109" rx="4.6" ry="5.4" fill="${INK}"/><ellipse cx="122" cy="109" rx="4.6" ry="5.4" fill="${INK}"/></g>`
    + line('M100 104V130Q92 134 91 129', 4.5, shade) + (l.beard?.(h) ?? '') + `<g class="lips">${line('M86 151Q100 157 114 151', 4, lips)}</g><g class="smile">${line('M83 149Q100 166 117 149', 4, lips)}</g>`
    + `<g class="hair">${l.solid ? '' : sides(h, id, fade, l.side)}${l.top(h)}</g>`
}

/** Shelf drawings for products without a photo. */
const shelf = [
  `<ellipse cx="100" cy="178" rx="62" ry="18" fill="${INK}"/><path d="M38 120V178Q38 196 100 196Q162 196 162 178V120Z" fill="${RED}"/><ellipse cx="100" cy="120" rx="62" ry="18" fill="#f06a50"/><ellipse cx="100" cy="117" rx="48" ry="12" fill="${WHITE}"/><path d="M60 156H140" stroke="${WHITE}" stroke-width="10"/>`,
  `<path d="M84 40H116V74H84Z" fill="${INK}"/><path d="M66 96Q66 74 84 74H116Q134 74 134 96V196H66Z" fill="${SKY}"/><path d="M66 122H134V168H66Z" fill="${WHITE}"/><path d="M80 138H120M80 152H106" stroke="${INK}" stroke-width="6"/>`,
  `<path d="M90 30H110V64H90Z" fill="${INK}"/><path d="M82 60H118V78H82Z" fill="#4a4e70"/><path d="M70 92Q70 78 84 78H116Q130 78 130 92V196H70Z" fill="#a5623f"/><path d="M70 116H130V170H70Z" fill="${YELLOW}"/><circle cx="100" cy="143" r="12" fill="${INK}"/>`,
  `<path d="M30 84H170V118H30Z" fill="${INK}"/>${[...Array.from({ length: 6 }, (_, i) => [30 + i * 13, 7]), ...Array.from({ length: 8 }, (_, i) => [108 + i * 8.3, 3.9])].map(([x, w]) => `<path d="M${x} 118h${w}v58h-${w}z" fill="${INK}"/>`).join('')}`,
]
export const drawProduct = (n: number) => shelf[n % shelf.length]
export const asImage = (inner: string, back: string, box = '0 0 200 230') => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}"><style>.eyes-shut,.lips{display:none}</style><rect width="200" height="230" fill="${back}"/>${inner}</svg>`)}`
