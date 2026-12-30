import { describe, expect, test } from 'vitest'
import { asDone, priceRange } from '../shared/prices.ts'
import { loadDatabase } from '../server/db.ts'
import { setup, TOMORROW } from './helpers.ts'

type S = ReturnType<typeof setup>
/** svc1 is 60 for 30 minutes. Omar (b2) takes 90 and 45 minutes for it. */
const omar = async (s: S, own: unknown = { svc1: { price: 90, duration: 45 } }) => { const o = await s.owner(); expect((await s.call('PUT', 'owner/barbers/b2', { own }, o)).status).toBe(200); return o }
const starts = async (s: S, q: string) => (await s.call('GET', `slots?date=${TOMORROW}&${q}`)).body as { start: number; barberIds: string[] }[]

describe('a barber with their own price and time', () => {
  test('falls back to the shop for what was left empty', () => {
    const cut = { id: 'svc1', price: 60, duration: 30 }
    expect(asDone(cut, { own: { svc1: { price: 90 } } })).toEqual({ id: 'svc1', price: 90, duration: 30 })
    expect(asDone(cut, { own: { svc2: { price: 90 } } })).toBe(cut)
    expect(asDone(cut)).toBe(cut)
  })
  test('gives a lowest price and says when it is not the only one', () => {
    const cut = { id: 'svc1', price: 60, duration: 30 }
    expect(priceRange(cut, [{ serviceIds: null }, { serviceIds: null, own: { svc1: { price: 90, duration: 45 } } }])).toEqual({ price: 60, most: 90, duration: 30, longest: 45 })
    expect(priceRange(cut, [{ serviceIds: ['svc2'] }, { serviceIds: null, own: { svc1: { price: 90 } } }])).toEqual({ price: 90, most: 90, duration: 30, longest: 30 })
    expect(priceRange(cut, [])).toEqual({ price: 60, most: 60, duration: 30, longest: 30 })
  })
  test('is booked at that price for that long', async () => {
    const s = setup(); await omar(s)
    const b = (await s.book({ barberId: 'b2' })).body.booking
    expect([b.price, b.end - b.start, b.items[0].price, b.items[0].duration]).toEqual([90, 45, 90, 45])
    const a = (await s.book({ barberId: 'b1', phone: '0597777777' })).body.booking
    expect([a.price, a.end - a.start]).toEqual([60, 30])
  })
  test('is only offered times that long fit', async () => {
    const s = setup(), o = await omar(s)
    await s.call('POST', 'staff/bookings', { name: 'X', serviceIds: ['svc3'], barberId: 'b2', date: TOMORROW, start: 630 }, o)
    await s.call('POST', 'staff/bookings', { name: 'X', serviceIds: ['svc3'], barberId: 'b1', date: TOMORROW, start: 630 }, o)
    expect((await starts(s, 'services=svc1&barber=b2')).some(x => x.start === 600)).toBe(false)
    expect((await starts(s, 'services=svc1&barber=any')).find(x => x.start === 600)!.barberIds).toEqual(['b1'])
  })
  test('counts everyone who comes along at that barber’s pace', async () => {
    const s = setup(), o = await omar(s)
    await s.call('POST', 'staff/bookings', { name: 'X', serviceIds: ['svc3'], barberId: 'b2', date: TOMORROW, start: 675 }, o)
    expect((await starts(s, 'services=svc1&each=svc1,svc1&barber=b2')).some(x => x.start === 600)).toBe(false)
    expect((await s.book({ barberId: 'b2', guests: [{ name: 'Son', serviceIds: ['svc1'] }] })).body.error).toBe('taken')
    const r = (await s.book({ barberId: 'b2', start: 720, guests: [{ name: 'Son', serviceIds: ['svc1'] }] })).body
    expect(r.party.map((p: any) => [p.price, p.end - p.start])).toEqual([[90, 45], [90, 45]])
  })
  test('“anyone” means the lowest price that is free, whoever has less to do', async () => {
    const s = setup(), o = await omar(s)
    await s.call('POST', 'staff/bookings', { name: 'X', serviceIds: ['svc1'], barberId: 'b1', date: TOMORROW, start: 900 }, o)
    expect((await s.book({ barberId: 'any' })).body.booking).toMatchObject({ barberId: 'b1', price: 60 })
    expect((await s.book({ barberId: 'any', phone: '0597777777' })).body.booking).toMatchObject({ barberId: 'b2', price: 90 })
  })
  test('never costs more than the customer was shown', async () => {
    const s = setup(); await omar(s)
    expect((await s.book({ barberId: 'b2', price: 60 })).body.error).toBe('priceChanged')
    expect((await loadDatabase(s.store)).db.bookings).toHaveLength(0)
    expect((await s.book({ barberId: 'b2', price: 90 })).status).toBe(201)
  })
  test('is used at the desk and when someone from the line sits down', async () => {
    const s = setup(), o = await omar(s)
    expect((await s.call('POST', 'staff/bookings', { name: 'X', serviceIds: ['svc1'], barberId: 'b2', date: TOMORROW, start: 600 }, o)).body.booking).toMatchObject({ price: 90, end: 645 })
    const e = (await s.call('POST', 'staff/queue', { name: 'Y', serviceIds: ['svc1'], barberId: 'any' }, o)).body.entry
    expect((await s.call('POST', 'staff/queue/' + e.id, { action: 'seat', barberId: 'b2' }, o)).body.booking.price).toBe(90)
  })
  test('keeps the price agreed when the owner changes it later', async () => {
    const s = setup(), o = await omar(s), code = (await s.book({ barberId: 'b2' })).body.booking.code
    await s.call('PUT', 'owner/barbers/b2', { own: { svc1: { price: 120 } } }, o)
    expect((await s.call('POST', 'my/find', { code, phone: '0591234567' })).body.booking.price).toBe(90)
  })
  test('is cleaned on the way in, and goes with a service that is removed', async () => {
    const s = setup(), o = await omar(s, { svc1: { price: '', duration: 45 }, svc2: { price: null }, svc3: { price: -5, duration: 9999 }, nope: { price: 5 } })
    const own = async () => (await loadDatabase(s.store)).db.barbers.find(b => b.id === 'b2')!.own
    expect(await own()).toEqual({ svc1: { duration: 45 } })
    await s.call('DELETE', 'owner/services/svc1', undefined, o)
    expect(await own()).toEqual({})
  })
  test('is only for the owner to set', async () => {
    const s = setup(), o = await s.owner(), b = await s.barber(o, 'b2')
    expect((await s.call('PUT', 'owner/barbers/b2', { own: { svc1: { price: 1 } } }, b)).status).toBe(403)
    await s.call('PUT', 'staff/schedule', { own: { svc1: { price: 1 } } }, b)
    expect((await loadDatabase(s.store)).db.barbers.find(x => x.id === 'b2')!.own ?? {}).toEqual({})
  })
  test('waits on the list for as long as that barber needs', async () => {
    const s = setup({ smsOn: true }), o = await omar(s)
    const ids = []
    for (const start of [600, 645]) ids.push((await s.call('POST', 'staff/bookings', { name: 'X', serviceIds: ['svc1'], barberId: 'b2', date: TOMORROW, start }, o)).body.booking.id)
    await s.call('PUT', 'staff/schedule', { barberId: 'b2', dates: [{ date: TOMORROW, open: 600, close: 690, closed: false }] }, o)
    await s.call('POST', 'waitlist', { name: 'Wait', phone: '0598888888', serviceIds: ['svc1'], each: ['svc1', 'svc1'], barberId: 'b2', date: TOMORROW, lang: 'en' })
    s.sent.length = 0
    await s.call('POST', 'staff/bookings/' + ids[0], { action: 'cancel' }, o)
    expect(s.sent.filter(m => m.to.includes('598888888'))).toHaveLength(0) // 45 minutes free, two people need 90
    await s.call('POST', 'staff/bookings/' + ids[1], { action: 'cancel' }, o)
    expect(s.sent.filter(m => m.to.includes('598888888'))).toHaveLength(1)
  })
})
