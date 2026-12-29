import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

test('every colour in the brand guide is a colour the app uses', () => {
  const guide = readFileSync('docs/brand-guidelines.md', 'utf8'), tokens = readFileSync('src/tokens.css', 'utf8').toLowerCase().replace(/#fff\b/g, '#ffffff')
  const colours = [...new Set(guide.match(/#[0-9a-f]{6}\b/gi)!.map(x => x.toLowerCase()))]
  expect(colours.length).toBeGreaterThan(8)
  expect(colours.filter(c => !tokens.includes(c))).toEqual([])
})

const tokens = readFileSync('src/tokens.css', 'utf8').toLowerCase()
const raw = (name: string) => tokens.match(new RegExp(`--${name}: ([^;]+);`))?.[1] ?? ''
const rgb = (v: string): number[] => { const h = /^var\(--([\w-]+)\)$/.exec(v); if (h) return rgb(raw(h[1])); const x = v.replace('#', '').replace(/^(.)(.)(.)$/, '$1$1$2$2$3$3'); return [0, 2, 4].map(i => parseInt(x.slice(i, i + 2), 16)) }
const light = (c: number[]) => { const [r, g, b] = c.map(x => x / 255).map(x => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b }
const ratio = (a: number[], b: number[]) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + .05) / (y + .05) }
/** A glass token is `rgb(r g b / alpha)`; this is what it looks like with one flat colour behind it. */
const through = (glass: string, behind: number[]) => { const m = /rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)\)/.exec(raw(glass)); if (!m) throw new Error(`no glass token --${glass}`); return behind.map((b, i) => Number(m[i + 1]) * Number(m[4]) + b * (1 - Number(m[4]))) }

test.each(['red', 'yellow', 'sky', 'pink', 'mint', 'white', 'wall', 'pole-blue', 'sky-high', 'sky-mid', 'sky-low', 'far'])('text on glass can be read with %s behind it', behind => {
  for (const glass of ['glass', 'glass-thick']) for (const text of ['ink', 'grey-6', 'red-dark']) expect(ratio(rgb(raw(text)), through(glass, rgb(raw(behind)))), `${text} on ${glass}`).toBeGreaterThanOrEqual(4.5)
  expect(ratio(rgb(raw('ink')), through('glass-sky', rgb(raw(behind)))), 'ink on glass-sky').toBeGreaterThanOrEqual(4.5)
  for (const text of ['white', 'yellow']) expect(ratio(rgb(raw(text)), through('glass-dark', rgb(raw(behind)))), `${text} on glass-dark`).toBeGreaterThanOrEqual(4.5)
})

test('a headline straight on the sky can be read over the pole and the sky', () => {
  for (const behind of ['sky-high', 'sky-mid', 'sky-low', 'red', 'pole-blue', 'white', 'far']) expect(ratio(rgb(raw('ink')), rgb(raw(behind))), behind).toBeGreaterThanOrEqual(3)
})
