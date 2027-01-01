import type { ShopCopy } from './types.ts'
import { normalizePhone } from './time.ts'

/** What can come back from a saved file, in the order it has to: a visit needs its client and its barber first. */
export const KINDS = ['services', 'barbers', 'customers', 'products', 'styles', 'packages', 'giftCards', 'bookings', 'sales', 'expenses', 'closings'] as const
export type Kind = typeof KINDS[number]
export type Copy = Omit<ShopCopy, 'months'>
export type Lists = { [K in Kind]?: Copy[K] }
/** What is inside the file: whose data, from which day. */
export interface SavedCopy { v: 1; shop: string; made: string; countryCode: string; data: Copy }
/** How much came back, and what had to stay out: the chair is somebody else's now, or the line made no sense. */
export interface Restored { added: number; taken: number; other: number }
export const MOST = 200

/** What makes one the same as another. A client is their number; a counted day is its date. */
export const keyOf = (kind: Kind, x: any, countryCode: string): string => kind === 'customers' ? normalizePhone(x.phone, countryCode) : kind === 'closings' ? x.date : x.id

/** Everything in the file the shop no longer has. What is still there is left alone, even when it changed since. */
export function missing(file: Copy, now: Copy, countryCode: string): Record<Kind, any[]> {
  return Object.fromEntries(KINDS.map(kind => {
    const have = new Set((now[kind] as any[]).map(x => keyOf(kind, x, countryCode)))
    return [kind, ((file[kind] ?? []) as any[]).filter(x => { const k = keyOf(kind, x, countryCode); return !!k && !have.has(k) && !!have.add(k) })]
  })) as Record<Kind, any[]>
}

/** What to send, in pieces small enough for one request each. A client who comes back also gets their name on the visits and cards that lost it. */
export function pieces(file: Copy, now: Copy, countryCode: string, picked: Record<Kind, any[]>): Lists[] {
  const back = new Set(picked.customers.map(x => keyOf('customers', x, countryCode))), old = new Map(file.bookings.map(b => [b.id, b])), cards = new Map(file.giftCards.map(g => [g.id, g]))
  const all: Record<Kind, any[]> = {
    ...picked,
    bookings: [...picked.bookings, ...now.bookings.flatMap(b => { const was = !b.phone && b.name === '–' ? old.get(b.id) : undefined; return was && back.has(normalizePhone(was.phone, countryCode)) ? [was] : [] })],
    giftCards: [...picked.giftCards, ...now.giftCards.flatMap(g => { const was = !g.customerId && !g.name ? cards.get(g.id) : undefined; return was?.customerId && back.has(was.customerId) ? [was] : [] })],
  }
  // By date, so the visits of one old month are together and its file is written once.
  all.bookings.sort((a, b) => a.date.localeCompare(b.date)); all.sales = [...all.sales].sort((a, b) => a.date.localeCompare(b.date))
  return KINDS.flatMap(kind => Array.from({ length: Math.ceil(all[kind].length / MOST) }, (_, k) => ({ [kind]: all[kind].slice(k * MOST, (k + 1) * MOST) }) as Lists))
}
