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

const behind = ['white', 'pole-cream', 'pole-red', 'pole-deep', 'cloud', 'horizon', 'sky-low', 'sky-dusk', 'sky-mid', 'sky-high']
test.each(behind)('text on glass can be read with %s behind it', back => {
  for (const glass of ['glass', 'glass-thick', 'glass-dark', 'glass-sky']) for (const text of ['cream', 'mist', 'blush', 'yellow']) expect(ratio(rgb(raw(text)), through(glass, rgb(raw(back)))), `${text} on ${glass}`).toBeGreaterThanOrEqual(4.5)
})

test('the light things carry dark text', () => {
  for (const fill of ['yellow', 'yellow-light', 'cream-2', 'white']) expect(ratio(rgb(raw('ink')), rgb(raw(fill))), fill).toBeGreaterThanOrEqual(4.5)
  expect(ratio(rgb(raw('ink-soft')), rgb(raw('cream-2')))).toBeGreaterThanOrEqual(4.5)
  for (const fill of ['booked', 'red-dark', 'wine', 'teal', 'green', 'navy', 'plum', 'brass']) expect(ratio(rgb(raw('cream')), rgb(raw(fill))), `cream on ${fill}`).toBeGreaterThanOrEqual(4.5)
})

test('a headline straight on the sky can be read', () => {
  for (const back of ['sky-high', 'sky-mid', 'sky-dusk', 'sky-low']) expect(ratio(rgb(raw('cream')), rgb(raw(back))), back).toBeGreaterThanOrEqual(3)
})
