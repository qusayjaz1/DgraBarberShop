import { describe, expect, test } from 'vitest'
import { loadDatabase } from '../server/db.ts'
import { iftarAt, nextRamadan, placeOf, planOf, ramadanDates, type RamadanPlan } from '../shared/ramadan.ts'
import { dayFor } from '../shared/slots.ts'
import { comingUp } from '../shared/special.ts'
import { addDays } from '../shared/time.ts'
import { setup } from './helpers.ts'

type S = ReturnType<typeof setup>
const JERUSALEM = { lat: 31.778, lng: 35.235 }, TZ = 'Asia/Jerusalem'
/** In 2026 the calendar has Ramadan from 18 February to 19 March. */
const FIRST = '2026-02-18', LAST = '2026-03-19'
const plan = (over: Partial<RamadanPlan> = {}): RamadanPlan => ({ from: FIRST, to: LAST, open: 720, close: 1560, before: 15, after: 45, all: true, ...over })
const db = async (s: S) => (await loadDatabase(s.store)).db
const shop = async () => { const s = setup({ now: new Date('2026-02-10T08:00:00+02:00') }), o = await s.owner(), d = await db(s); return { s, o, d } }
const save = (s: S, o: string, dates: unknown, more = {}) => s.call('PUT', 'staff/schedule', { shop: true, dates, ...more }, o)
const near = (got: number | null, want: number) => { expect(got).not.toBeNull(); expect(Math.abs(got! - want)).toBeLessThanOrEqual(3) }

describe('when Ramadan is', () => {
  test('is read from the calendar, this year and the next', () => {
    expect(nextRamadan('2026-02-10')).toEqual({ from: FIRST, to: LAST })
    expect(nextRamadan('2026-12-31')).toEqual({ from: '2027-02-08', to: '2027-03-08' })
  })
  test('stays the same one while it is on, and is the next one after it', () => {
    expect(nextRamadan('2026-03-01')).toEqual({ from: FIRST, to: LAST }); expect(nextRamadan(LAST)).toEqual({ from: FIRST, to: LAST })
    expect(nextRamadan('2026-03-20')!.from).toBe('2027-02-08')
  })
})
describe('when the sun goes down', () => {
  test('is right through the year, summer time included', () => {
    near(iftarAt('2026-12-21', JERUSALEM, TZ), 16 * 60 + 39); near(iftarAt('2026-06-21', JERUSALEM, TZ), 19 * 60 + 47)
  })
  test('comes later through the month', () => {
    const a = iftarAt(FIRST, JERUSALEM, TZ)!, b = iftarAt(LAST, JERUSALEM, TZ)!
    expect(b - a).toBeGreaterThan(18); expect(b - a).toBeLessThan(26)
  })
  test('needs a place, and knows one for the shops it was made for', () => {
    expect(placeOf({ ...JERUSALEM, timezone: 'Europe/Paris' })).toEqual(JERUSALEM)
    expect(placeOf({ lat: null, lng: null, timezone: TZ })).not.toBeNull(); expect(placeOf({ lat: null, lng: null, timezone: 'Europe/Paris' })).toBeNull()
  })
  test('is nothing where the sun does not set', () => { expect(iftarAt('2026-06-21', { lat: 78, lng: 15 }, 'Europe/Oslo')).toBeNull() })
})

describe('the days it writes', () => {
  test('one for each day, with a break round its own iftar', async () => {
    const { d } = await shop(), out = ramadanDates(d.settings, plan())
    expect(out).toHaveLength(30); expect(out[0]).toMatchObject({ date: FIRST, open: 720, close: 1560, closed: false, all: true }); expect(out.at(-1)!.date).toBe(LAST)
    for (const x of out) { expect(x.rest!.start).toBeLessThanOrEqual(x.iftar! - 15); expect(x.rest!.start).toBeGreaterThan(x.iftar! - 20); expect(x.rest!.end).toBeGreaterThanOrEqual(x.iftar! + 45); expect(x.rest!.end).toBeLessThan(x.iftar! + 50); expect(x.rest!.start % 5 + x.rest!.end % 5).toBe(0) }
    expect(out.at(-1)!.rest!.start).toBeGreaterThan(out[0].rest!.start)
  })
  test('leaves days off and days the owner set alone, and replaces an earlier plan', async () => {
    const { d } = await shop(); d.settings.hours[5] = { ...d.settings.hours[5], closed: true }
    d.settings.dates = [{ date: '2026-03-01', open: 0, close: 0, closed: true }, { date: '2026-05-01', open: 600, close: 900, closed: false }]
    d.settings.dates = ramadanDates(d.settings, plan({ from: addDays(FIRST, -1) })); const out = ramadanDates(d.settings, plan({ close: 1500 }))
    expect(out.find(x => x.date === addDays(FIRST, -1))).toBeUndefined(); expect(out.find(x => x.date === '2026-03-01')).toMatchObject({ closed: true }); expect(out.find(x => x.date === '2026-05-01')).toMatchObject({ open: 600 })
    expect(out.find(x => x.date === '2026-02-20')).toBeUndefined() // a Friday
    expect(out.filter(x => x.iftar !== undefined).every(x => x.close === 1500)).toBe(true); expect(out.map(x => x.date)).toEqual([...out.map(x => x.date)].sort())
  })
  test('has no break when the shop opens after it, and a short one when it opens in the middle', async () => {
    const { d } = await shop()
    expect(ramadanDates(d.settings, plan({ open: 1200 }))[0].rest).toBeNull()
    const mid = ramadanDates(d.settings, plan({ open: 1050 }))[0]; expect(mid.rest!.start).toBe(1050); expect(mid.rest!.end).toBeGreaterThan(1050)
  })
  test('can be read back to change it', async () => {
    const { d } = await shop(); expect(planOf(d.settings.dates)).toBeNull()
    d.settings.dates = ramadanDates(d.settings, plan({ before: 30, after: 60, all: false })); expect(planOf(d.settings.dates)).toEqual(plan({ before: 30, after: 60, all: false }))
  })
})

describe('in the shop', () => {
  const noon = [540, 1020]
  test('takes bookings into the night and none over iftar', async () => {
    const { s, o, d } = await shop(); expect((await save(s, o, ramadanDates(d.settings, plan()))).body.saved).toBe(true)
    const kept = (await db(s)).settings.dates[0], starts = (await s.call('GET', `slots?services=svc1&barber=b1&date=${FIRST}`)).body.map((x: any) => x.start) as number[]
    expect(kept).toMatchObject({ iftar: expect.any(Number), all: true }); expect(starts[0]).toBe(720); expect(starts.at(-1)).toBe(1530)
    expect(starts.some(x => x + 30 > kept.rest!.start && x < kept.rest!.end)).toBe(false); expect(starts.some(x => x < kept.rest!.start)).toBe(true)
  })
  test('a barber with a week of their own works the nights too, but keeps their day off', async () => {
    const { d } = await shop(), b = d.barbers[0]; b.hours = Array.from({ length: 7 }, (_, k) => ({ open: noon[0], close: noon[1], closed: k === 1, rest: { start: 720, end: 750 } }))
    d.settings.dates = ramadanDates(d.settings, plan()); const first = d.settings.dates[0]
    expect(dayFor(d, b, FIRST)).toEqual({ start: 720, end: 1560, rest: first.rest })
    expect(dayFor(d, b, '2026-02-23')).toBeNull() // a Monday
    b.dates = [{ date: FIRST, open: 780, close: 900, closed: false, rest: null }]; expect(dayFor(d, b, FIRST)).toEqual({ start: 780, end: 900, rest: null })
  })
  test('or keeps their own hours, with the break', async () => {
    const { d } = await shop(), b = d.barbers[0]; b.hours = Array.from({ length: 7 }, () => ({ open: 540, close: 1260, closed: false, rest: null }))
    d.settings.dates = ramadanDates(d.settings, plan({ all: false }))
    expect(dayFor(d, b, FIRST)).toEqual({ start: 720, end: 1260, rest: d.settings.dates[0].rest })
  })
  test('asks about people who are booked at iftar before it saves', async () => {
    const { s, o, d } = await shop(); await s.book({ date: FIRST, start: 1020 }); const dates = ramadanDates(d.settings, plan())
    const r = await save(s, o, dates); expect(r.body).toMatchObject({ saved: false }); expect(r.body.affected).toHaveLength(1)
    expect((await save(s, o, dates, { then: 'keep' })).body.saved).toBe(true)
  })
  test('only the shop has an iftar, and only a sensible one', async () => {
    const { s, o } = await shop(), x = { date: FIRST, open: 720, close: 1560, closed: false, rest: null }
    await save(s, o, [{ ...x, iftar: 'now', all: 'yes' }]); let k = (await db(s)).settings.dates[0]; expect('iftar' in k || 'all' in k).toBe(false)
    await save(s, o, [{ ...x, iftar: 5000 }]); k = (await db(s)).settings.dates[0]; expect('iftar' in k).toBe(false)
    await s.call('PUT', 'staff/schedule', { barberId: 'b1', dates: [{ ...x, iftar: 1040, all: true }] }, o); expect('iftar' in (await db(s)).barbers[0].dates[0]).toBe(false)
  })
  test('is one line in a shop with a day off every week too', async () => {
    const { d } = await shop(); d.settings.hours[5] = { ...d.settings.hours[5], closed: true }
    expect(comingUp(ramadanDates(d.settings, plan()), '2026-02-10')).toMatchObject([{ from: FIRST, to: LAST, iftar: true }])
  })
  test('is one line for customers to the last day', async () => {
    const { d } = await shop(), dates = ramadanDates(d.settings, plan())
    expect(comingUp(dates, '2026-02-10')).toMatchObject([{ from: FIRST, to: LAST, iftar: true }])
    expect(comingUp([...dates, { date: addDays(LAST, 1), open: 720, close: 1560, closed: false }], LAST)).toMatchObject([{ to: LAST, iftar: true }, { from: addDays(LAST, 1) }])
  })
})
