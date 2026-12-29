import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

test('every colour in the brand guide is a colour the app uses', () => {
  const guide = readFileSync('docs/brand-guidelines.md', 'utf8'), tokens = readFileSync('src/tokens.css', 'utf8').toLowerCase().replace(/#fff\b/g, '#ffffff')
  const colours = [...new Set(guide.match(/#[0-9a-f]{6}\b/gi)!.map(x => x.toLowerCase()))]
  expect(colours.length).toBeGreaterThan(8)
  expect(colours.filter(c => !tokens.includes(c))).toEqual([])
})
