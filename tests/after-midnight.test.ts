import { describe, expect, test } from 'vitest'
import { loadDatabase } from '../server/db.ts'
import { buildReport } from '../shared/report.ts'
import { busy, dayFor, daySlots, dayStates, workNow } from '../shared/slots.ts'
import { addDays, closesAt, hhmm, realDay, workMinute } from '../shared/time.ts'
import { phone, setup, TODAY, TOMORROW } from './helpers.ts'

type S = ReturnType<typeof setup>
const SAMI = '0591234567', THURSDAY = addDays(TODAY, 2)
const day = (open: number, close: number, more = {}) => ({ open, close, closed: false, rest: null, ...more }), week = (open: number, close: number) => Array.from({ length: 7 }, () => day(open, close))
const db = async (s: S) => (await loadDatabase(s.store)).db
const clock = (s: S, date: string, time: string) => s.setNow(new Date(`${date}T${time}:00+02:00`))
/** Every day from nine in the morning until two at night. */
const late = async (close = 1560, opts = {}) => {
  const s = setup(opts), o = await s.owner()
  expect((await s.call('PUT', 'owner/settings', { hours: week(540, close) }, o)).status).toBe(200)
  return { s, o }
}
const slots = async (s: S, date: string, barber = 'b1') => (await s.call('GET', `slots?services=svc1&barber=${barber}&date=${date}`)).body.map((x: any) => x.start) as number[]

describe('time past midnight', () => {
  test('reads as a clock, and belongs to the next day of the calendar', () => {
    expect([1439, 1440, 1500, 1800].map(hhmm)).toEqual(['23:59', '00:00', '01:00', '06:00'])
    expect(realDay(TODAY, 1380)).toEqual({ date: TODAY, minute: 1380 }); expect(realDay(TODAY, 1500)).toEqual({ date: TOMORROW, minute: 60 })
  })
  test('a closing time that is not after the opening is the next night', () => {
    expect(closesAt(540, 1260)).toBe(1260); expect(closesAt(540, 120)).toBe(1560); expect(closesAt(540, 0)).toBe(1440)
    expect(closesAt(540, 540)).toBe(540) // would be a whole day round, which nobody means
  })
  test('a time typed at the desk goes to the night when the day runs that late', () => {
    expect(workMinute({ start: 540, end: 1560 }, 60)).toBe(1500); expect(workMinute({ start: 540, end: 1560 }, 600)).toBe(600)
    expect(workMinute({ start: 540, end: 1260 }, 60)).toBe(60); expect(workMinute(null, 60)).toBe(60)
    expect(workMinute({ start: 540, end: 1560 }, 180)).toBe(180)
  })
})

describe('hours', () => {
  test('may run until six in the morning, and no longer', async () => {
    const { s, o } = await late(1800), set = (h: object) => s.call('PUT', 'owner/settings', { hours: Array(7).fill(h) }, o)
    expect((await db(s)).settings.hours[0].close).toBe(1800)
    await set(day(540, 2000)); expect((await db(s)).settings.hours[0].close).toBeLessThanOrEqual(1800)
    expect((await set(day(300, 1790))).status).toBe(400)
    expect((await set(day(540, 1560, { rest: { start: 1440, end: 1470 } }))).status).toBe(200)
  })
  test('the next morning starts only when the night is over', async () => {
    const { s } = await late(1560), d = await db(s)
    d.settings.hours = d.settings.hours.map(h => ({ ...h, open: 60, close: 1470 }))
    expect(dayFor(d, d.barbers[0], TOMORROW)).toMatchObject({ start: 60, end: 1470 })
    d.settings.dates = [{ date: TODAY, ...day(540, 1560) }]
    expect(dayFor(d, d.barbers[0], TOMORROW)).toMatchObject({ start: 120, end: 1470 })
  })
  test('are offered up to the end of the night', async () => {
    const { s } = await late(), all = await slots(s, TOMORROW)
    expect(all).toContain(1440); expect(all.at(-1)).toBe(1530); expect(all[0]).toBe(540)
  })
})

describe('what the working day is', () => {
  const at = async (s: S, date: string, time: string) => { clock(s, date, time); return (await s.call('GET', 'config')).body as { today: string; now: number; queue: { open: boolean } } }
  test('stays yesterday until the shop has closed, and a while longer to take the money', async () => {
    const { s } = await late()
    expect(await at(s, TODAY, '23:30')).toMatchObject({ today: TODAY, now: 1410 })
    expect(await at(s, TOMORROW, '00:30')).toMatchObject({ today: TODAY, now: 1470, queue: { open: true } })
    expect(await at(s, TOMORROW, '02:30')).toMatchObject({ today: TODAY, now: 1590, queue: { open: false } })
    expect(await at(s, TOMORROW, '03:00')).toMatchObject({ today: TOMORROW, now: 180 })
  })
  test('changes at midnight in a shop that closes before it', async () => {
    const s = setup(); await s.owner()
    expect(await at(s, TOMORROW, '00:30')).toMatchObject({ today: TOMORROW, now: 30 })
  })
  test('looks at the night itself, not at the week', async () => {
    const { s } = await late(1260), d = await db(s), now = { date: TOMORROW, minute: 40 }
    expect(workNow(d, now)).toEqual(now)
    d.settings.dates = [{ date: TODAY, ...day(540, 1500) }]
    expect(workNow(d, now)).toEqual({ date: TODAY, minute: 1480 })
  })
  test('a day that is over is not shown to customers as the first one', async () => {
    const { s } = await late(); clock(s, TOMORROW, '02:30')
    const d = await db(s), days = dayStates(d, { serviceIds: ['svc1'], barberId: 'any', now: workNow(d, { date: TOMORROW, minute: 150 }) })
    expect(days[0]).toMatchObject({ date: TOMORROW, state: 'open' })
  })
  test('the nightly clean-up still runs while the shop is open', async () => {
    const { s } = await late(1800); await s.store.set('pic/lost', { x: 1 }, null)
    clock(s, TOMORROW, '03:02'); await s.api.tick('https://shop.test')
    expect(await s.store.list('pic/')).toEqual([])
  })
})

describe('a visit after midnight', () => {
  test('is booked on the night it belongs to, and says the real day', async () => {
    const { s, o } = await late(1560, { smsOn: true }); await s.call('POST', 'staff/push', { sub: phone('owner') }, o)
    const r = await s.book({ date: TOMORROW, start: 1500 })
    expect(r.status).toBe(201); expect(r.body.booking).toMatchObject({ date: TOMORROW, start: 1500, end: 1530 })
    const told = s.rang.find(x => x.to === 'owner' && x.tag !== 'hello')!.body
    expect(told).toContain('Thursday'); expect(told).toContain('01:00'); expect(told).not.toContain('Wednesday')
    expect(s.sent[0].text).toContain('Thursday'); expect(s.sent[0].text).toContain('01:00')
  })
  test('can be booked while the night is on, and holds the chair', async () => {
    const { s } = await late(); clock(s, TOMORROW, '00:10')
    expect((await s.book({ date: TODAY, start: 1500 })).status).toBe(201)
    expect((await s.book({ date: TODAY, start: 1500, name: 'Omar', phone: '0592222222' }, '2.2.2.2')).status).toBe(409)
    expect(await slots(s, TODAY)).toEqual([1530])
  })
  test('keeps its chair from the morning after', async () => {
    const { s } = await late(); await s.book({ date: TODAY, start: 1500 }); const d = await db(s)
    expect(busy(d, 'b1', TOMORROW)).toContainEqual({ start: 60, end: 90 })
    d.bookings[0] = { ...d.bookings[0], date: TOMORROW, start: 30, end: 60 }
    expect(busy(d, 'b1', TODAY)).toContainEqual({ start: 1470, end: 1500 })
  })
  test('a whole day off takes the night with it, and not the night before', async () => {
    const { s, o } = await late()
    await s.book({ date: TODAY, start: 1500 }); await s.book({ date: TOMORROW, start: 1500, name: 'Lina', phone: '0597777777' }, '3.3.3.3')
    const r = await s.call('POST', 'staff/blocks', { ask: true, date: TOMORROW, barberId: 'b1', start: 0, end: 1440 }, o)
    expect(r.body.affected.map((x: any) => x.name)).toEqual(['Lina'])
    await s.call('POST', 'staff/blocks', { date: THURSDAY, barberId: 'b1', start: 0, end: 1440 }, o)
    expect(await slots(s, THURSDAY)).toEqual([])
  })
  test('the desk may add and move one there, and nobody gets it past six', async () => {
    const { s, o } = await late(), add = (start: number) => s.call('POST', 'staff/bookings', { name: 'Ali', phone: '', serviceIds: ['svc1'], barberId: 'b1', date: TODAY, start }, o)
    const r = await add(1500); expect(r.status).toBe(201); expect(r.body.booking.start).toBe(1500)
    expect((await add(1900)).body.booking?.start ?? 0).toBeLessThan(1800)
    const m = await s.call('POST', 'staff/bookings/' + r.body.booking.id, { action: 'move', date: TODAY, start: 1530, barberId: 'b1' }, o)
    expect(m.status).toBe(200); expect((await db(s)).bookings.find(b => b.id === r.body.booking.id)).toMatchObject({ date: TODAY, start: 1530 })
  })
  test('is reminded by the hours before it, never as tomorrow', async () => {
    const { s } = await late(), code = (await s.book({ date: TOMORROW, start: 1500 })).body.booking.code
    await s.call('POST', 'push', { sub: phone('sami'), tickets: [{ code, phone: SAMI }] })
    const rang = () => s.rang.filter(r => r.to === 'sami' && r.tag !== 'hello')
    clock(s, TODAY, '18:30'); await s.api.tick('https://shop.test'); expect(rang()).toEqual([])
    clock(s, TOMORROW, '23:10'); await s.api.tick('https://shop.test'); expect(rang()).toHaveLength(1); expect(rang()[0].body).toContain('01:00')
  })
  test('is paid into the night it belongs to', async () => {
    const { s, o } = await late(), id = (await s.call('POST', 'staff/bookings', { name: 'Ali', phone: '', serviceIds: ['svc1'], barberId: 'b1', date: TODAY, start: 1530 }, o)).body.booking.id
    clock(s, TOMORROW, '02:10')
    expect((await s.call('POST', 'staff/bookings/' + id, { action: 'finish', payment: { amount: 50, tip: 0, method: 'cash', free: false } }, o)).status).toBe(200)
    const state = (await s.call('GET', 'staff/state', undefined, o)).body
    expect(state).toMatchObject({ today: TODAY, taken: 50 })
  })
  test('is counted at its real hour in the busy hours', async () => {
    const { s, o } = await late(), id = (await s.call('POST', 'staff/bookings', { name: 'Ali', phone: '', serviceIds: ['svc1'], barberId: 'b1', date: TODAY, start: 1500 }, o)).body.booking.id
    await s.call('POST', 'staff/bookings/' + id, { action: 'finish', payment: { amount: 50, tip: 0, method: 'cash', free: false } }, o)
    const d = await db(s), { heat } = buildReport(d.bookings, d.barbers, TODAY, TODAY, d, true)
    expect(heat[3][1]).toBe(1); expect(heat.flat().reduce((a, b) => a + b, 0)).toBe(1); expect(heat.every(r => r.length === 24)).toBe(true)
  })
  test('taking the night away asks about the people in it', async () => {
    const { s, o } = await late(); await s.book({ date: TOMORROW, start: 1500 })
    const r = await s.call('PUT', 'staff/schedule', { shop: true, hours: week(540, 1440) }, o)
    expect(r.body).toMatchObject({ saved: false }); expect(r.body.affected).toHaveLength(1)
  })
  test('is found by the slots again when it goes', async () => {
    const { s } = await late(), d = await db(s)
    expect(daySlots(d, { date: TOMORROW, serviceIds: ['svc1'], barberId: 'b1', now: { date: TODAY, minute: 480 } }).at(-1)!.start).toBe(1530)
  })
})
