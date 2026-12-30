import { describe, expect, test } from 'vitest'
import { comingUp, spread } from '../shared/special.ts'
import type { DayHours } from '../shared/types.ts'
import { loadDatabase } from '../server/db.ts'
import { setup, TODAY, TOMORROW } from './helpers.ts'

type S = ReturnType<typeof setup>
const long = { open: 480, close: 1380, closed: false, rest: null }
const special = async (s: S, dates: unknown[], more = {}) => { const o = await s.owner(); expect((await s.call('PUT', 'staff/schedule', { shop: true, dates, ...more }, o)).status).toBe(200); return o }
const day = async (s: S, date: string) => (await s.call('GET', 'days?services=svc1&barber=any')).body.find((d: any) => d.date === date).state
const config = async (s: S) => (await s.call('GET', 'config')).body

describe('a day for walk-ins only', () => {
  test('takes no bookings online and says why', async () => {
    const s = setup(); await special(s, [{ date: TOMORROW, ...long, only: 'queue' }])
    expect(await day(s, TOMORROW)).toBe('queue')
    expect((await s.call('GET', `slots?services=svc1&barber=any&date=${TOMORROW}`)).body).toEqual([])
    expect((await s.book()).body.error).toBe('taken')
    expect((await config(s)).nextFree.b1.date).toBe(TODAY)
  })
  test('keeps who is already booked, and the desk can still add someone', async () => {
    const s = setup(), code = (await s.book()).body.booking.code, o = await special(s, [{ date: TOMORROW, ...long, only: 'queue' }])
    expect((await s.call('POST', 'my/find', { code, phone: '0591234567' })).body.booking).toMatchObject({ status: 'booked', start: 600 })
    expect((await s.call('POST', 'staff/bookings', { name: 'X', serviceIds: ['svc1'], barberId: 'b1', date: TOMORROW, start: 700 }, o)).status).toBe(201)
  })
  test('opens the line even in a shop that has none on other days', async () => {
    const s = setup({ now: new Date(`${TODAY}T12:00:00+02:00`) }), o = await special(s, [])
    await s.call('PUT', 'owner/settings', { queueOn: false }, o)
    expect((await config(s)).queue.open).toBe(false)
    await s.call('PUT', 'staff/schedule', { shop: true, dates: [{ date: TODAY, ...long, only: 'queue' }] }, o)
    expect((await config(s)).queue.open).toBe(true)
    expect((await s.call('POST', 'queue', { name: 'A', phone: '0591234567', serviceIds: ['svc1'], barberId: 'any' })).status).toBe(201)
  })
})
describe('a day for bookings only', () => {
  test('closes the line to customers, not to the desk', async () => {
    const s = setup({ now: new Date(`${TODAY}T12:00:00+02:00`) }), o = await special(s, [{ date: TODAY, ...long, only: 'bookings' }])
    expect((await config(s)).queue.open).toBe(false)
    expect((await s.call('POST', 'queue', { name: 'A', phone: '0591234567', serviceIds: ['svc1'], barberId: 'any' })).body.error).toBe('queueClosed')
    expect((await s.call('POST', 'staff/queue', { name: 'A', serviceIds: ['svc1'], barberId: 'any' }, o)).status).toBe(201)
    expect((await s.book({ date: TODAY, start: 900 })).status).toBe(201)
  })
})
test('only the shop decides who a day is for, and only with words we know', async () => {
  const s = setup(), o = await special(s, [{ date: TOMORROW, ...long, only: 'vip' }, { date: '2026-01-08', ...long, closed: true, only: 'queue' }])
  await s.call('PUT', 'staff/schedule', { barberId: 'b1', dates: [{ date: TOMORROW, ...long, only: 'queue' }] }, o)
  const { db } = await loadDatabase(s.store)
  expect([...db.settings.dates, ...db.barbers[0].dates].some(d => 'only' in d)).toBe(false)
})
describe('several days at once', () => {
  const week: DayHours[] = Array.from({ length: 7 }, (_, k) => ({ open: 540, close: 1260, closed: k === 5, rest: null }))
  test('writes each day once and leaves the others alone', () => {
    const was = [{ date: '2026-03-18', ...long }, { date: '2026-03-20', ...long, closed: true }], out = spread(was, week, '2026-03-19', '2026-03-21', long)
    expect(out.map(d => [d.date, d.open, d.closed])).toEqual([['2026-03-18', 480, false], ['2026-03-19', 480, false], ['2026-03-20', 480, false], ['2026-03-21', 480, false]])
  })
  test('can keep the usual hours and only change who may come, and a day usually closed stays closed', () => {
    expect(spread([], week, '2026-03-19', '2026-03-20', 'usual', 'queue')).toEqual([{ date: '2026-03-19', ...week[4], only: 'queue' }]) // the 20th is a Friday
  })
  test('goes back to the usual week', () => {
    expect(spread([{ date: '2026-03-19', ...long }], week, '2026-03-18', '2026-03-22', 'usual')).toEqual([])
  })
  test('is one line for customers while nothing changes', () => {
    const list = [...spread([], week, '2026-03-17', '2026-03-19', long, 'queue'), { date: '2026-03-20', ...long, closed: true }, { date: '2026-03-10', ...long }, { date: '2026-05-01', ...long }]
    expect(comingUp(list, '2026-03-15')).toEqual([{ from: '2026-03-17', to: '2026-03-19', closed: false, open: 480, close: 1380, only: 'queue' }, { from: '2026-03-20', to: '2026-03-20', closed: true, open: 480, close: 1380, only: undefined }])
  })
})
