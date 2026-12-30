import { describe, expect, test } from 'vitest'
import { atQuiet, quietOff } from '../shared/quiet.ts'
import { loadDatabase } from '../server/db.ts'
import { setup, TOMORROW } from './helpers.ts'

type S = ReturnType<typeof setup>
/** Tomorrow is a Wednesday. Classic haircut is 60. A fifth less from 10:00 to 13:00. */
const quiet = [{ days: [3], start: 600, end: 780, percent: 20 }]
const on = async (s: S, list: unknown = quiet) => { const o = await s.owner(); expect((await s.call('PUT', 'owner/settings', { quiet: list }, o)).status).toBe(200); return o }
const move = (s: S, code: string, start: number, more = {}) => s.call('POST', 'my/move', { code, phone: '0591234567', date: TOMORROW, start, ...more })
const saved = async (s: S) => (await loadDatabase(s.store)).db.bookings

describe('quiet hours', () => {
  test('count by when the visit starts, on their own days', () => {
    const s = { quiet, dates: [] }
    expect([599, 600, 779, 780].map(m => quietOff(s, TOMORROW, m))).toEqual([0, 20, 20, 0])
    expect(quietOff(s, '2026-01-08', 600)).toBe(0)
    expect(quietOff({ dates: [] }, TOMORROW, 600)).toBe(0)
  })
  test('take the better of two that overlap, and leave special days alone', () => {
    const two = [...quiet, { days: [3], start: 660, end: 700, percent: 30 }]
    expect(quietOff({ quiet: two, dates: [] }, TOMORROW, 660)).toBe(30)
    expect(quietOff({ quiet, dates: [{ date: TOMORROW, open: 540, close: 1260, closed: false }] }, TOMORROW, 600)).toBe(0)
  })
  test('give whole numbers, and always start again from the full price', () => {
    const once = atQuiet([{ price: 55 }], 15)
    expect(once).toEqual([{ price: 47, full: 55 }])
    expect(atQuiet(once, 50)).toEqual([{ price: 28, full: 55 }])
    expect(atQuiet(once, 0)).toEqual([{ price: 55 }])
    expect(atQuiet([{ price: 0 }], 20)).toEqual([{ price: 0 }])
  })
  test('make a booking cheaper, for everyone who comes along', async () => {
    const s = setup(); await on(s)
    expect((await s.book()).body.booking).toMatchObject({ price: 48, items: [{ price: 48, full: 60 }] })
    const r = (await s.book({ start: 765, phone: '0597777777', guests: [{ name: 'Son', serviceIds: ['svc1'] }] })).body
    expect(r.party.map((p: any) => p.price)).toEqual([48, 48])
    const later = (await s.book({ start: 900, phone: '0598888888' })).body.booking
    expect(later.price).toBe(60); expect(later.items[0].full).toBeUndefined()
  })
  test('count for a booking by phone, not for the walk-in line', async () => {
    const s = setup({ now: new Date('2026-01-07T09:00:00Z') }), o = await on(s)
    expect((await s.call('POST', 'staff/bookings', { name: 'X', serviceIds: ['svc1'], barberId: 'b1', date: TOMORROW, start: 720 }, o)).body.booking.price).toBe(48)
    const e = (await s.call('POST', 'staff/queue', { name: 'Y', serviceIds: ['svc1'], barberId: 'any' }, o)).body.entry
    expect((await s.call('POST', 'staff/queue/' + e.id, { action: 'seat', barberId: 'b2' }, o)).body.booking.price).toBe(60)
  })
  test('refuse a price that has gone up since it was shown', async () => {
    const s = setup(), o = await on(s)
    await s.call('PUT', 'owner/settings', { quiet: [] }, o)
    expect((await s.book({ price: 48 })).body.error).toBe('priceChanged')
  })
  test('leave with a visit that moves out of them, once the customer has seen the price', async () => {
    const s = setup(); await on(s)
    const { code } = (await s.book()).body.booking
    expect((await move(s, code, 900)).body.error).toBe('priceChanged')
    expect((await saved(s))[0]).toMatchObject({ start: 600, price: 48 })
    const b = (await move(s, code, 900, { price: 60 })).body.booking
    expect(b.price).toBe(60); expect(b.items[0].full).toBeUndefined()
    expect((await move(s, code, 660)).body.booking.price).toBe(48)
  })
  test('never bring a price under the deposit that was paid', async () => {
    const s = setup(), o = await on(s, [{ ...quiet[0], percent: 50 }]), b = (await s.book({ start: 900 })).body.booking, id = (await saved(s))[0].id
    await s.call('POST', 'staff/bookings/' + id, { action: 'deposit', amount: 40, method: 'cash' }, o)
    expect((await move(s, b.code, 660)).body.booking).toMatchObject({ start: 660, price: 60 })
  })
  test('ask for no more ahead than the visit costs', async () => {
    const s = setup(), o = await on(s, [{ ...quiet[0], percent: 50 }])
    await s.call('PUT', 'owner/settings', { depositAsk: 50, depositHow: 'Cash' }, o)
    const b = (await s.book({ start: 900 })).body
    expect(b.deposit.amount).toBe(50)
    expect((await move(s, b.booking.code, 660)).body.deposit.amount).toBe(30)
  })
  test('change nothing when the shop moves a visit', async () => {
    const s = setup(), o = await on(s); await s.book()
    const id = (await saved(s))[0].id
    await s.call('POST', 'staff/bookings/' + id, { action: 'move', date: TOMORROW, start: 900 }, o)
    expect((await saved(s))[0]).toMatchObject({ start: 900, price: 48 })
  })
  test('are for the owner to set, and only as a discount', async () => {
    const s = setup(), o = await on(s)
    for (const bad of [{ percent: 0 }, { percent: -20 }, { percent: 60 }, { days: [] }, { days: [9] }, { end: 600 }]) expect((await s.call('PUT', 'owner/settings', { quiet: [{ ...quiet[0], ...bad }] }, o)).body.error).toBe('quiet')
    expect((await s.call('PUT', 'owner/settings', { quiet: Array(9).fill(quiet[0]) }, o)).body.error).toBe('quiet')
    expect((await loadDatabase(s.store)).db.settings.quiet).toEqual(quiet)
    expect((await s.call('GET', 'config')).body.settings.quiet).toEqual(quiet)
  })
})
