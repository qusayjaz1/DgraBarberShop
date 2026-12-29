import { describe, expect, test } from 'vitest'
import type { ShopCard } from '../shared/types.ts'
import { arrange, distance, fold } from '../shared/find.ts'

const card = (over: Partial<ShopCard>): ShopCard => ({ id: 'a', kind: 'shop', name: 'A', nameAr: '', nameHe: '', area: 'Harbour', areaAr: '', areaHe: '', about: '', aboutAr: '', aboutHe: '', currency: '₪', lat: null, lng: null, today: '2026-01-06', barbers: 1, faces: [], from: 40, rating: { average: 0, count: 0 }, next: { date: '2026-01-06', start: 600 }, open: true, queue: { open: false, waiting: 0, minutes: 0 }, weddingFrom: 0, art: [], words: '', ...over })
const list = [
  card({ id: 'late', name: 'Late Cuts', next: { date: '2026-01-07', start: 540 }, from: 30, rating: { average: 5, count: 1 }, lat: 32, lng: 35 }),
  card({ id: 'soon', name: 'Soon', nameAr: 'أحمد وإخوانه', area: 'Old Town', from: 60, rating: { average: 4.8, count: 60 }, words: 'Skin fade سكين فيد Yousef', lat: 31.9, lng: 35.2, weddingFrom: 300 }),
  card({ id: 'never', name: 'Never', next: null, open: false, from: 45, queue: { open: true, waiting: 2, minutes: 30 } }),
]
const ids = (q: Parameters<typeof arrange>[1]) => arrange(list, q).map(x => x.id)

describe('finding a shop among many', () => {
  test('the first free chair comes first, and a shop with none comes last', () => expect(ids({})).toEqual(['soon', 'late', 'never']))
  test('search reads names, places, services and barbers in any language', () => {
    expect(ids({ q: 'late' })).toEqual(['late']); expect(ids({ q: 'old  TOWN' })).toEqual(['soon']); expect(ids({ q: 'yousef fade' })).toEqual(['soon'])
    expect(ids({ q: 'nothing like it' })).toEqual([])
  })
  test('Arabic is found however the alef and the last letter are typed', () => {
    expect(ids({ q: 'احمد' })).toEqual(['soon']); expect(fold('مدرسة أُخرى')).toBe(fold('مدرسه اخري'))
  })
  test('filters work together', () => {
    expect(ids({ open: true, weddings: true })).toEqual(['soon']); expect(ids({ queue: true })).toEqual(['never']); expect(ids({ area: 'Harbour', open: true })).toEqual(['late']); expect(ids({ favourites: ['late'] })).toEqual(['late'])
  })
  test('one lucky review does not beat sixty good ones', () => expect(ids({ sort: 'rating' })[0]).toBe('soon'))
  test('cheapest first, and nearest first with unknown places last', () => {
    expect(ids({ sort: 'price' })).toEqual(['late', 'never', 'soon']); expect(ids({ sort: 'near', here: { lat: 31.9, lng: 35.21 } })).toEqual(['soon', 'late', 'never'])
  })
  test('distance is in kilometres', () => expect(distance({ lat: 31.9, lng: 35.2 }, { lat: 32, lng: 35.2 })).toBeCloseTo(11.1, 0))
})
