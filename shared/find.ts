import type { ShopCard } from './types.ts'

export interface Spot { lat: number; lng: number }
export type SortBy = 'soonest' | 'rating' | 'price' | 'near'
export interface Wish { q?: string; area?: string; open?: boolean; weddings?: boolean; queue?: boolean; favourites?: string[]; sort?: SortBy; here?: Spot | null }

/** Letters people type in more than one way become one: case, accents, the alefs, ta marbuta, alef maqsura and vowel marks. */
export const fold = (s: string) => s.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f\u0591-\u05c7\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim()

/** Kilometres between two places. */
export function distance(a: Spot, b: Spot) {
  const rad = Math.PI / 180, h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lng - a.lng) * rad / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}
export const howFar = (x: Pick<ShopCard, 'lat' | 'lng'>, here?: Spot | null) => here && x.lat !== null && x.lng !== null ? distance(here, { lat: x.lat, lng: x.lng }) : null

const soon = (x: ShopCard) => x.next ? x.next.date + String(x.next.start).padStart(4, '0') : 'z'
/** A few stars from few people count for less: every shop starts with five visits at 4. */
const trust = (x: ShopCard) => (x.rating.average * x.rating.count + 20) / (x.rating.count + 5)

/** The shops that match, in the order asked for. Ties go to the first free chair. */
export function arrange(shops: ShopCard[], w: Wish): ShopCard[] {
  const asked = fold(w.q ?? '').split(' ').filter(Boolean)
  const by: Record<SortBy, (a: ShopCard, b: ShopCard) => number> = {
    soonest: () => 0, rating: (a, b) => trust(b) - trust(a), price: (a, b) => a.from - b.from,
    near: (a, b) => (howFar(a, w.here) ?? 1e6) - (howFar(b, w.here) ?? 1e6),
  }
  return shops.filter(x => {
    if ((w.open && !x.open) || (w.weddings && !x.weddingFrom) || (w.queue && !x.queue.open) || (w.area && x.area !== w.area) || (w.favourites && !w.favourites.includes(x.id))) return false
    const text = asked.length ? fold([x.name, x.nameAr, x.nameHe, x.area, x.areaAr, x.areaHe, x.words].join(' ')) : ''
    return asked.every(word => text.includes(word))
  }).sort((a, b) => by[w.sort ?? 'soonest'](a, b) || soon(a).localeCompare(soon(b)) || a.name.localeCompare(b.name))
}
