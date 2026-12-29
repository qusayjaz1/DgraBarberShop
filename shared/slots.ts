import type { Barber, Database, DayInfo, QueueEntry, QueueSummary, Slot } from './types.ts'
import { addDays, daysBetween, weekday, type Moment } from './time.ts'

type Book = Pick<Database, 'settings' | 'services' | 'barbers' | 'bookings' | 'blocks' | 'queue'>
interface Span { start: number; end: number }

export const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end

export function hoursFor(db: Pick<Database, 'settings'>, barber: Pick<Barber, 'hours'>, date: string): Span | null {
  const shop = db.settings.hours[weekday(date)]
  const own = barber.hours?.[weekday(date)] ?? shop
  if (shop.closed || own.closed) return null
  const start = Math.max(shop.open, own.open), end = Math.min(shop.close, own.close)
  return start < end ? { start, end } : null
}

/** What already occupies a barber: live bookings and blocked time. A finished visit gives its spare minutes back. */
export function busy(db: Book, barberId: string, date: string, opts: { ignore?: string[]; bookings?: boolean } = {}): Span[] {
  const blocks = db.blocks.filter(b => b.date === date && (!b.barberId || b.barberId === barberId))
  if (opts.bookings === false) return blocks
  return [...blocks, ...db.bookings.filter(b => b.date === date && b.barberId === barberId && !opts.ignore?.includes(b.id) && (b.status === 'booked' || b.status === 'inChair'))]
}

export const totalMinutes = (db: Book, serviceIds: string[]) => serviceIds.reduce((n, id) => n + (db.services.find(s => s.id === id)?.duration ?? 0), 0)

export function barbersFor(db: Book, barberId: string, serviceIds: string[]): Barber[] {
  return db.barbers.filter(b => b.active && (barberId === 'any' || !barberId || b.id === barberId) && (!b.serviceIds || serviceIds.every(s => b.serviceIds!.includes(s) || !db.services.some(x => x.id === s))))
}

export interface SlotQuery { date: string; serviceIds: string[]; barberId: string; now: Moment; ignore?: string[]; ignoreBookings?: boolean; /** Minutes, when a booking keeps a length the services no longer add up to. */ length?: number }

export function daySlots(db: Book, q: SlotQuery): Slot[] {
  const ahead = daysBetween(q.now.date, q.date), length = q.length || totalMinutes(db, q.serviceIds)
  if (ahead < 0 || ahead > db.settings.daysAhead || !length) return []
  const step = db.settings.slotMinutes, found = new Map<number, string[]>()
  for (const barber of barbersFor(db, q.barberId, q.serviceIds)) {
    const open = hoursFor(db, barber, q.date)
    if (!open) continue
    const taken = busy(db, barber.id, q.date, { ignore: q.ignore, bookings: !q.ignoreBookings })
    for (let start = Math.ceil(open.start / step) * step; start + length <= open.end; start += step) {
      if (ahead === 0 && start < q.now.minute + db.settings.leadMinutes) continue
      if (taken.some(t => overlaps(t, { start, end: start + length }))) continue
      found.set(start, [...(found.get(start) ?? []), barber.id])
    }
  }
  return [...found].sort((a, b) => a[0] - b[0]).map(([start, barberIds]) => ({ start, barberIds }))
}

export function dayStates(db: Book, q: Omit<SlotQuery, 'date'>): DayInfo[] {
  return Array.from({ length: db.settings.daysAhead + 1 }, (_, i) => {
    const date = addDays(q.now.date, i), n = daySlots(db, { ...q, date }).length
    if (n) return { date, state: n <= 3 ? 'few' : 'open' }
    return { date, state: daySlots(db, { ...q, date, ignoreBookings: true }).length ? 'full' : 'closed' }
  })
}

export const inLine = (db: Book, date: string): QueueEntry[] => db.queue.filter(e => e.date === date && (e.status === 'waiting' || e.status === 'called'))

/** Seats everyone in line, in order, into the first real gap, and returns the wait in minutes for each. */
export function queueWaits(db: Book, now: Moment, extra?: { serviceIds: string[]; barberId: string }): number[] {
  const line: { serviceIds: string[]; barberId: string }[] = inLine(db, now.date)
  const taken = new Map<string, Span[]>()
  return (extra ? [...line, extra] : line).map(entry => {
    const length = totalMinutes(db, entry.serviceIds) || 30
    let best: { barber: string; start: number } | null = null
    for (const barber of barbersFor(db, entry.barberId, entry.serviceIds)) {
      const open = hoursFor(db, barber, now.date)
      if (!open) continue
      const spans = [...busy(db, barber.id, now.date), ...(taken.get(barber.id) ?? [])].sort((a, b) => a.start - b.start)
      let start = Math.max(now.minute, open.start)
      for (const s of spans) if (overlaps(s, { start, end: start + length })) start = s.end
      if (start < open.end && (!best || start < best.start)) best = { barber: barber.id, start }
    }
    if (!best) return -1
    taken.set(best.barber, [...(taken.get(best.barber) ?? []), { start: best.start, end: best.start + length }])
    return best.start - now.minute
  })
}

export function queueSummary(db: Book, now: Moment): QueueSummary {
  const shortest = db.services.filter(s => s.active).sort((a, b) => a.duration - b.duration)[0]
  const wait = shortest ? queueWaits(db, now, { serviceIds: [shortest.id], barberId: 'any' }).at(-1)! : -1
  const working = db.barbers.some(b => { const h = b.active && hoursFor(db, b, now.date); return h && now.minute >= h.start && now.minute < h.end })
  return { open: db.settings.queueOn && working && wait >= 0, waiting: inLine(db, now.date).length, minutes: Math.max(0, wait) }
}
