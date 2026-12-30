import { describe, expect, test } from 'vitest'
import { daySlots, hoursFor } from '../shared/slots.ts'
import { freshDatabase, loadDatabase } from '../server/db.ts'
import { MemoryStore } from '../server/store.ts'
import { setup, TODAY, TOMORROW } from './helpers.ts'

const WED = '2026-01-07', FRI = '2026-01-09', now = { date: TODAY, minute: 480 }
const starts = (db: any, date: string, barberId = 'b1') => daySlots(db, { date, serviceIds: ['svc1'], barberId, now }).map(s => s.start)
const week = (over: Record<number, object> = {}) => Array.from({ length: 7 }, (_, i) => ({ open: 540, close: 1260, closed: false, ...over[i] }))

describe('what a day looks like', () => {
  test('one date can differ from the week, for a barber or the whole shop', () => {
    const db = freshDatabase('x')
    db.barbers[0].dates = [{ date: WED, open: 720, close: 900, closed: false }, { date: FRI, open: 0, close: 0, closed: true }]
    expect(hoursFor(db, db.barbers[0], WED)).toEqual({ start: 720, end: 900 }); expect(hoursFor(db, db.barbers[0], FRI)).toBeNull()
    expect(starts(db, FRI, 'b2').length).toBeGreaterThan(0)
    db.settings.dates = [{ date: FRI, open: 600, close: 700, closed: false }]
    expect(hoursFor(db, db.barbers[1], FRI)).toEqual({ start: 600, end: 700 })
  })
  test('a weekly break is never offered, but staff may still book over it', () => {
    const db = freshDatabase('x'); db.barbers[0].hours = week({ 3: { rest: { start: 780, end: 840 } } })
    const s = starts(db, WED)
    expect(s).toContain(750); expect(s).toContain(840); expect(s.some(x => x > 750 && x < 840)).toBe(false)
  })
  test('a barber stays inside the shop\'s hours unless the owner lets them work outside', () => {
    const db = freshDatabase('x'); db.settings.hours[5].closed = true
    db.barbers[0].dates = [{ date: FRI, open: 420, close: 600, closed: false }]
    expect(hoursFor(db, db.barbers[0], FRI)).toBeNull()
    db.barbers[0].anyHours = true
    expect(hoursFor(db, db.barbers[0], FRI)).toEqual({ start: 420, end: 600 })
  })
  test('leaves the gap a barber asked for between clients', () => {
    const db = freshDatabase('x'); db.barbers[0].gap = 15
    db.bookings.push({ id: 'k', barberId: 'b1', date: WED, start: 600, end: 630, status: 'booked' } as any)
    const s = starts(db, WED)
    expect(s).toContain(645); expect(s).not.toContain(630); expect(s).toContain(555); expect(s).not.toContain(570)
  })
  test('every other week off', () => {
    const db = freshDatabase('x'); db.barbers[0].hours = week({ 3: { closed: false } }); db.barbers[0].otherWeek = week({ 3: { closed: true } }); db.barbers[0].otherFrom = '2026-01-11'
    expect(hoursFor(db, db.barbers[0], '2026-01-07')).not.toBeNull(); expect(hoursFor(db, db.barbers[0], '2026-01-14')).toBeNull(); expect(hoursFor(db, db.barbers[0], '2026-01-21')).not.toBeNull()
  })
  test('a barber who paused online booking is not offered to customers', () => {
    const db = freshDatabase('x'); db.barbers[0].paused = true
    expect(starts(db, WED)).toEqual([]); expect(starts(db, WED, 'any').length).toBeGreaterThan(0)
  })
})

describe('a barber changes their own days', () => {
  const start = async () => { const s = setup({ smsOn: true }), owner = await s.owner(), me = await s.barber(owner); return { ...s, ownerToken: owner, me } }
  test('week, break, single dates, gap and pause, and customers see it at once', async () => {
    const s = await start()
    const r = await s.call('PUT', 'staff/schedule', { hours: week({ 3: { open: 600, close: 1200, rest: { start: 780, end: 810 } } }), dates: [{ date: FRI, closed: true, open: 0, close: 0 }], gap: 10 }, s.me)
    expect(r.status).toBe(200); expect(r.body.barber).toMatchObject({ gap: 10, dates: [{ date: FRI, closed: true }] })
    const slots = (await s.call('GET', `slots?services=svc1&barber=b1&date=${WED}`)).body
    expect(slots[0].start).toBe(600); expect(slots.some((x: any) => x.start === 780)).toBe(false)
    expect((await s.call('GET', `slots?services=svc1&barber=b1&date=${FRI}`)).body).toEqual([])
  })
  test('never someone else\'s, whatever they send', async () => {
    const s = await start()
    await s.call('PUT', 'staff/schedule', { barberId: 'b2', gap: 25, anyHours: true, commission: 100 }, s.me)
    const team = (await s.call('GET', 'staff/state', undefined, s.ownerToken)).body.barbers
    expect(team[1].gap).toBe(0); expect(team[0]).toMatchObject({ gap: 25, anyHours: false, commission: 50 })
  })
  test('is told who is already booked, before anything changes', async () => {
    const s = await start(); await s.book()
    const day = { dates: [{ date: TOMORROW, closed: true, open: 0, close: 0 }] }
    const r = await s.call('PUT', 'staff/schedule', day, s.me)
    expect(r.status).toBe(200); expect(r.body.saved).toBe(false); expect(r.body.affected).toMatchObject([{ name: 'Sami', date: TOMORROW, start: 600 }])
    expect((await s.call('GET', 'staff/state', undefined, s.me)).body.barbers[0].dates).toEqual([])
  })
  test('then keeps them, or cancels and tells them', async () => {
    const s = await start(); await s.book()
    const day = { dates: [{ date: TOMORROW, closed: true, open: 0, close: 0 }] }
    expect((await s.call('PUT', 'staff/schedule', { ...day, then: 'keep' }, s.me)).body.saved).toBe(true)
    let b = (await s.call('GET', 'staff/state', undefined, s.me)).body.bookings
    expect(b[0].status).toBe('booked')
    s.sent.length = 0
    await s.call('PUT', 'staff/schedule', { dates: [], then: 'keep' }, s.me)
    expect((await s.call('PUT', 'staff/schedule', { ...day, then: 'cancel' }, s.me)).body.saved).toBe(true)
    b = (await s.call('GET', 'staff/state', undefined, s.me)).body.bookings
    expect(b[0]).toMatchObject({ status: 'cancelled', cancelledBy: 'staff' }); expect(s.sent).toHaveLength(1)
  })
  test('or hands them to another barber who is free then, and says who is left', async () => {
    const s = await start(); await s.book(); await s.book({ phone: '0592222222', name: 'Laith', start: 660 })
    await s.call('POST', 'staff/blocks', { barberId: 'b2', date: TOMORROW, start: 660, end: 720 }, s.ownerToken); s.sent.length = 0
    const r = await s.call('PUT', 'staff/schedule', { dates: [{ date: TOMORROW, closed: true, open: 0, close: 0 }], then: 'swap' }, s.me)
    expect(r.body.saved).toBe(true); expect(r.body.left).toMatchObject([{ name: 'Laith' }]); expect(s.sent).toHaveLength(1)
    const all = (await s.call('GET', 'staff/state', undefined, s.ownerToken)).body.bookings
    expect(all.find((b: any) => b.name === 'Sami')).toMatchObject({ barberId: 'b2', start: 600, status: 'booked' }); expect(all.find((b: any) => b.name === 'Laith')).toMatchObject({ barberId: 'b1', status: 'booked' })
  })
  test('time off asks the same question first', async () => {
    const s = await start(); await s.book()
    const off = { date: TOMORROW, start: 0, end: 1440, ask: true }
    expect((await s.call('POST', 'staff/blocks', off, s.me)).body).toMatchObject({ saved: false, affected: [{ name: 'Sami' }] })
    expect((await s.call('GET', 'staff/state', undefined, s.me)).body.blocks).toEqual([])
    await s.call('POST', 'staff/blocks', { ...off, then: 'cancel' }, s.me)
    const st = (await s.call('GET', 'staff/state', undefined, s.me)).body; expect(st.blocks).toHaveLength(1); expect(st.bookings[0].status).toBe('cancelled')
  })
  test('the owner closes the whole shop for one date the same way', async () => {
    const s = await start(); await s.book()
    const r = await s.call('PUT', 'staff/schedule', { shop: true, dates: [{ date: TOMORROW, closed: true, open: 0, close: 0 }] }, s.ownerToken)
    expect(r.body).toMatchObject({ saved: false, affected: [{ name: 'Sami' }] })
    expect((await s.call('PUT', 'staff/schedule', { shop: true, dates: [] }, s.me)).body.error).toBe('ownerOnly')
  })
  test('someone already outside the hours is not brought up again', async () => {
    const s = await start(); await s.book()
    await s.call('PUT', 'staff/schedule', { dates: [{ date: TOMORROW, closed: true, open: 0, close: 0 }], then: 'keep' }, s.me)
    expect((await s.call('PUT', 'staff/schedule', { gap: 5 }, s.me)).body).toMatchObject({ saved: true })
  })
  test('the owner can keep the hours to themselves', async () => {
    const s = await start(); await s.call('PUT', 'owner/barbers/b1', { ownsHours: false }, s.ownerToken)
    expect((await s.call('PUT', 'staff/schedule', { gap: 5 }, s.me)).body.error).toBe('ownerOnly')
    expect((await s.call('PUT', 'staff/schedule', { barberId: 'b1', gap: 5 }, s.ownerToken)).body.saved).toBe(true)
  })
  test('refuses nonsense', async () => {
    const s = await start()
    expect((await s.call('PUT', 'staff/schedule', { hours: week({ 1: { open: 900, close: 600 } }) }, s.me)).body.error).toBe('hours')
    expect((await s.call('PUT', 'staff/schedule', { hours: week({ 1: { rest: { start: 100, end: 200 } } }) }, s.me)).body.error).toBe('rest')
    expect((await s.call('PUT', 'staff/schedule', { dates: [{ date: 'soon', closed: true }] }, s.me)).body.error).toBe('time')
  })
  test('dates that have passed are cleared away', async () => {
    const s = await start()
    const r = await s.call('PUT', 'staff/schedule', { dates: [{ date: '2025-12-01', closed: true, open: 0, close: 0 }, { date: FRI, closed: true, open: 0, close: 0 }] }, s.me)
    expect(r.body.barber.dates.map((d: any) => d.date)).toEqual([FRI])
  })
})

describe('a barber\'s own page', () => {
  test('they write about themselves, pick their services and change their PIN, not their pay', async () => {
    const s = setup(), owner = await s.owner(), me = await s.barber(owner)
    const r = await s.call('PUT', 'staff/me', { bio: 'Fades since 2010', bioAr: 'فيد', specialty: 'Skin fades', serviceIds: ['svc1'], commission: 99, active: false }, me)
    expect(r.body).toMatchObject({ bio: 'Fades since 2010', specialty: 'Skin fades', serviceIds: ['svc1'], commission: 50, active: true }); expect(r.body.pinHash).toBeUndefined()
    const shown = (await s.call('GET', 'config')).body.barbers[0]
    expect(shown).toMatchObject({ bio: 'Fades since 2010' }); for (const k of ['commission', 'pinHash', 'ownsHours']) expect(shown).not.toHaveProperty(k)
    expect((await s.call('PUT', 'staff/pin', { current: '000000', pin: '313131' }, me)).body.error).toBe('wrongPin')
    const fresh = (await s.call('PUT', 'staff/pin', { current: '771204', pin: '313131' }, me)).body.token
    expect((await s.call('GET', 'staff/state', undefined, me)).status).toBe(401); expect((await s.call('GET', 'staff/state', undefined, fresh)).status).toBe(200)
  })
  test('they add and remove pictures of their own work only', async () => {
    const s = setup(), owner = await s.owner(), me = await s.barber(owner), png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
    const url = (await s.call('POST', 'staff/images', { data: png }, me)).body.url
    const mine = (await s.call('POST', 'staff/photos', { image: url, barberId: 'b2' }, me)).body
    expect(mine.barberId).toBe('b1')
    const url2 = (await s.call('POST', 'staff/images', { data: png }, owner)).body.url, shops = (await s.call('POST', 'staff/photos', { image: url2, barberId: 'b2' }, owner)).body
    expect(shops.barberId).toBe('b2')
    expect((await s.call('DELETE', 'staff/photos/' + shops.id, undefined, me)).status).toBe(404); expect((await s.call('DELETE', 'staff/photos/' + mine.id, undefined, me)).status).toBe(200)
  })
})

test('a shop saved before all this opens unchanged', async () => {
  const old: any = freshDatabase('s'); old.version = 4
  for (const k of ['dates', 'area', 'areaAr', 'areaHe', 'lat', 'lng']) delete old.settings[k]
  for (const b of old.barbers) for (const k of ['dates', 'gap', 'paused', 'anyHours', 'ownsHours', 'otherWeek', 'otherFrom', 'bio', 'bioAr', 'bioHe', 'weddings']) delete b[k]
  for (const k of ['packages', 'weddings']) delete old[k]
  const { db } = await loadDatabase(new MemoryStore([['db', JSON.stringify(old)]]))
  expect(db.version).toBe(6); expect(db.barbers[0]).toMatchObject({ dates: [], gap: 0, paused: false, ownsHours: true, anyHours: false }); expect(db.packages).toEqual([]); expect(starts(db, WED).length).toBeGreaterThan(10)
})
