import type { Barber, Booking, Database, DayHours, DayInfo, QueueEntry, QueueSummary, Slot } from './types.ts'
import { asDone } from './prices.ts'
import { addDays, daysBetween, LATEST, weekday, type Moment } from './time.ts'

type Book = Pick<Database, 'settings' | 'services' | 'barbers' | 'bookings' | 'blocks' | 'queue'>
interface Span { start: number; end: number }

export const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end

type Hours = Pick<Barber, 'hours' | 'dates' | 'otherWeek' | 'otherFrom' | 'anyHours'>
type ShopHours = { settings: Pick<Database['settings'], 'hours' | 'dates'> }

/** The hours a barber set for a date: that date itself, else the week it falls in. Null when they follow the shop. */
function ownDay(barber: Hours, date: string): DayHours | null {
  const single = barber.dates.find(d => d.date === date), day = weekday(date)
  if (single) return single
  if (barber.otherWeek && barber.otherFrom) {
    const weeks = Math.floor(daysBetween(addDays(barber.otherFrom, -weekday(barber.otherFrom)), date) / 7)
    if (weeks >= 0 && weeks % 2 === 0) return barber.otherWeek[day]
  }
  return barber.hours?.[day] ?? null
}

/** The hours as they were set, before the night before is taken into account. */
function setHours(db: ShopHours, barber: Hours, date: string): Span & { rest: Span | null } | null {
  const special = db.settings.dates.find(d => d.date === date), shop = special ?? db.settings.hours[weekday(date)], iftar = special?.iftar !== undefined && !barber.dates.some(d => d.date === date)
  const week = ownDay(barber, date), mine = iftar && special.all && !week?.closed ? null : week, own = mine ?? shop
  if (own.closed || (shop.closed && !(barber.anyHours && mine))) return null
  const free = barber.anyHours && !!mine, start = free ? own.open : Math.max(shop.open, own.open), end = free ? own.close : Math.min(shop.close, own.close)
  return start < end ? { start, end, rest: (iftar ? shop : own).rest ?? null } : null
}
/** When a barber works on a date, and their break. A single date beats the week; the shop's hours are the limit unless the barber may work outside them. */
export function dayFor(db: ShopHours, barber: Hours, date: string): Span & { rest: Span | null } | null {
  const day = setHours(db, barber, date)
  if (!day || day.start >= LATEST - 1440) return day
  const start = Math.max(day.start, (setHours(db, barber, addDays(date, -1))?.end ?? 0) - 1440) // one night ends before the next day begins
  return start < day.end ? { ...day, start } : null
}
/** For how long after closing it is still that day, so the last visit is paid into the night it belongs to. */
const AFTER = 60
/** The day the shop is working on. Past midnight it stays yesterday until the night is over, and the minutes go on counting. */
export function workNow(db: ShopHours & Pick<Database, 'barbers'>, now: Moment): Moment {
  const night = { date: addDays(now.date, -1), minute: now.minute + 1440 }, team = db.barbers.filter(b => b.active), shop = db.settings.dates.find(d => d.date === night.date) ?? db.settings.hours[weekday(night.date)]
  const end = Math.max(shop.closed ? 0 : shop.close, ...team.map(b => dayFor(db, b, night.date)?.end ?? 0))
  if (end <= 1440 || night.minute >= end + AFTER) return now
  return night.minute >= end && team.some(b => (dayFor(db, b, now.date)?.start ?? 1440) <= now.minute) ? now : night
}
export function hoursFor(db: ShopHours, barber: Hours, date: string): Span | null {
  const d = dayFor(db, barber, date)
  return d && { start: d.start, end: d.end }
}
/** Whether a booking still falls inside the hours its barber works. */
export function fits(db: ShopHours, barber: Hours, b: Pick<Booking, 'date' | 'start' | 'end'>) {
  const d = dayFor(db, barber, b.date)
  return !!d && b.start >= d.start && b.end <= d.end && !(d.rest && overlaps(d.rest, b))
}

/** What a block takes: a whole day off goes on until the night is over. */
export const blocked = <T extends Span>(b: T): T => b.start === 0 && b.end === 1440 ? { ...b, end: LATEST } : b
/** What already occupies a barber: live bookings and blocked time. A finished visit gives its spare minutes back. */
export function busy(db: Book, barberId: string, date: string, opts: { ignore?: string[]; bookings?: boolean } = {}): Span[] {
  const blocks = db.blocks.filter(b => b.date === date && (!b.barberId || b.barberId === barberId)).map(blocked)
  if (opts.bookings === false) return blocks
  return [...blocks, ...bookedSpans(db, barberId, date, opts.ignore)]
}
function bookedSpans(db: Book, barberId: string, date: string, ignore?: string[]): Span[] {
  const live = db.bookings.filter(b => b.barberId === barberId && !ignore?.includes(b.id) && (b.status === 'booked' || b.status === 'inChair')), by = (n: number) => live.filter(b => b.date === addDays(date, n))
  // The hours after midnight are the same hours as the next morning, and one chair holds one person.
  const shifted = (list: Booking[], by: number) => list.map(b => ({ start: b.start + by, end: b.end + by }))
  return [...by(0), ...shifted(by(-1).filter(b => b.end > 1440), -1440), ...shifted(by(1).filter(b => b.start < LATEST - 1440), 1440)]
}

/** How long these services take this barber. An id that comes twice counts twice. */
export const totalMinutes = (db: Book, serviceIds: string[], barber?: Barber) => serviceIds.reduce((n, id) => { const s = db.services.find(s => s.id === id); return n + (s ? asDone(s, barber).duration : 0) }, 0)
/** Who a day is for, when the shop made it bookings only or walk-ins only. */
const onlyOn = (db: ShopHours, date: string) => db.settings.dates.find(d => d.date === date && !d.closed)?.only

export function barbersFor(db: Book, barberId: string, serviceIds: string[]): Barber[] {
  return db.barbers.filter(b => b.active && (barberId === 'any' || !barberId || b.id === barberId) && (!b.serviceIds || serviceIds.every(s => b.serviceIds!.includes(s) || !db.services.some(x => x.id === s))))
}

export interface SlotQuery { date: string; serviceIds: string[]; /** One id for each person's service, when several come together. */ each?: string[]; barberId: string; now: Moment; ignore?: string[]; ignoreBookings?: boolean; /** Minutes, when a booking keeps a length the services no longer add up to. */ length?: number }

export function daySlots(db: Book, q: SlotQuery): Slot[] {
  const ahead = daysBetween(q.now.date, q.date)
  if (ahead < 0 || ahead > db.settings.daysAhead || onlyOn(db, q.date) === 'queue') return []
  const step = db.settings.slotMinutes, found = new Map<number, string[]>()
  for (const barber of barbersFor(db, q.barberId, q.serviceIds)) {
    const open = dayFor(db, barber, q.date), length = q.length || totalMinutes(db, q.each?.length ? q.each : q.serviceIds, barber)
    if (!open || barber.paused || !length) continue
    const taken = [...busy(db, barber.id, q.date, { bookings: false }), ...(open.rest ? [open.rest] : [])]
    if (!q.ignoreBookings) taken.push(...bookedSpans(db, barber.id, q.date, q.ignore).map(b => ({ start: b.start - barber.gap, end: b.end + barber.gap })))
    for (let start = Math.ceil(open.start / step) * step; start + length <= open.end; start += step) {
      if (ahead === 0 && start < q.now.minute + db.settings.leadMinutes) continue
      if (taken.some(t => overlaps(t, { start, end: start + length }))) continue
      found.set(start, [...(found.get(start) ?? []), barber.id])
    }
  }
  return [...found].sort((a, b) => a[0] - b[0]).map(([start, barberIds]) => ({ start, barberIds }))
}

export function dayStates(db: Book, q: Omit<SlotQuery, 'date'>): DayInfo[] {
  const days = Array.from({ length: db.settings.daysAhead + 1 }, (_, i): DayInfo => {
    const date = addDays(q.now.date, i), n = daySlots(db, { ...q, date }).length
    if (n) return { date, state: n <= 3 ? 'few' : 'open' }
    if (onlyOn(db, date) === 'queue') return { date, state: 'queue' }
    return { date, state: daySlots(db, { ...q, date, ignoreBookings: true }).length ? 'full' : 'closed' }
  })
  // Late at night the working day may be over already, while its date is still the one we are on.
  return q.now.minute >= 1440 && days[0].state === 'closed' ? days.slice(1) : days
}

export const inLine = (db: Book, date: string): QueueEntry[] => db.queue.filter(e => e.date === date && (e.status === 'waiting' || e.status === 'called'))

/** Seats everyone in line, in order, into the first real gap, and returns the wait in minutes for each. */
export function queueWaits(db: Book, now: Moment, extra?: { serviceIds: string[]; barberId: string }): number[] {
  const line: { serviceIds: string[]; barberId: string }[] = inLine(db, now.date)
  const taken = new Map<string, Span[]>()
  return (extra ? [...line, extra] : line).map(entry => {
    let best: { barber: string; start: number; length: number } | null = null
    for (const barber of barbersFor(db, entry.barberId, entry.serviceIds)) {
      const open = dayFor(db, barber, now.date), length = totalMinutes(db, entry.serviceIds, barber) || 30
      if (!open) continue
      const spans = [...busy(db, barber.id, now.date), ...(open.rest ? [open.rest] : []), ...(taken.get(barber.id) ?? [])].sort((a, b) => a.start - b.start)
      let start = Math.max(now.minute, open.start)
      for (const s of spans) if (overlaps(s, { start, end: start + length })) start = s.end
      if (start < open.end && (!best || start < best.start)) best = { barber: barber.id, start, length }
    }
    if (!best) return -1
    taken.set(best.barber, [...(taken.get(best.barber) ?? []), { start: best.start, end: best.start + best.length }])
    return best.start - now.minute
  })
}

export function queueSummary(db: Book, now: Moment): QueueSummary {
  const shortest = db.services.filter(s => s.active).sort((a, b) => a.duration - b.duration)[0]
  const wait = shortest ? queueWaits(db, now, { serviceIds: [shortest.id], barberId: 'any' }).at(-1)! : -1
  const working = db.barbers.some(b => { const h = b.active && hoursFor(db, b, now.date); return h && now.minute >= h.start && now.minute < h.end })
  const only = onlyOn(db, now.date)
  return { open: (only === 'queue' || (db.settings.queueOn && !only)) && working && wait >= 0, waiting: inLine(db, now.date).length, minutes: Math.max(0, wait) }
}

/** The first time a barber can be booked, for the shortest service they do. */
export function nextFree(db: Book, barber: Barber, now: Moment) {
  const shortest = db.services.filter(s => s.active && (!barber.serviceIds || barber.serviceIds.includes(s.id))).map(s => asDone(s, barber)).sort((a, b) => a.duration - b.duration)[0]
  for (let i = 0; shortest && !barber.paused && i <= db.settings.daysAhead; i++) {
    const date = addDays(now.date, i), slot = daySlots(db, { date, serviceIds: [shortest.id], barberId: barber.id, now })[0]
    if (slot) return { date, start: slot.start }
  }
  return null
}
