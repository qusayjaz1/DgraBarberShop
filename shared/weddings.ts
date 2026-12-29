import type { Barber, Database, Package } from './types.ts'
import { busy, dayFor, overlaps } from './slots.ts'

/** What a package comes to for this many people, in the shop or where the groom is. */
export function quote(p: Pick<Package, 'price' | 'people' | 'extra' | 'minutes' | 'extraMinutes' | 'travel'>, q: { people: number; place: 'shop' | 'away' }) {
  const more = Math.max(0, q.people - p.people)
  return { price: p.price + more * p.extra + (q.place === 'away' ? p.travel : 0), minutes: p.minutes + more * p.extraMinutes }
}

/** Whether a barber has one open stretch this long on a date. Weddings are planned far ahead, so the shop's booking window does not count. */
export function freeFor(db: Pick<Database, 'settings' | 'services' | 'barbers' | 'bookings' | 'blocks' | 'queue'>, barber: Barber, date: string, minutes: number) {
  const day = dayFor(db, barber, date)
  if (!day) return false
  const taken = busy(db, barber.id, date)
  for (let start = day.start; start + minutes <= day.end; start += 15) if (!taken.some(t => overlaps(t, { start, end: start + minutes }))) return true
  return false
}
