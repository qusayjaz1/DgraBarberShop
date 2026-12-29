import { describe, expect, test } from 'vitest'
import type { Database } from '../shared/types.ts'
import { addDays } from '../shared/time.ts'
import { setup, TODAY, TOMORROW } from './helpers.ts'

type S = ReturnType<typeof setup>
const db = async (s: S) => (await s.store.get<Database>('db'))!.value

describe('choosing a cut by number', () => {
  test('the cut stays on the booking, for the customer and the barber', async () => {
    const s = setup(), o = await s.owner(), cut = (await s.call('GET', 'config')).body.styles[1]
    const b = (await s.book({ styleId: cut.id, fade: 'high', serviceIds: [cut.serviceId] })).body.booking
    expect(b.cut).toMatchObject({ art: cut.art, name: cut.name, fade: 'high' })
    const seen = (await s.call('GET', 'staff/state', undefined, o)).body.bookings[0]
    expect(seen.cut).toMatchObject({ art: cut.art, name: cut.name })
  })
  test('an unknown cut is ignored instead of blocking the booking', async () => {
    const s = setup(), r = await s.book({ styleId: 'nope', fade: 'sideways' })
    expect(r.status).toBe(201); expect(r.body.booking.cut).toBeNull()
  })
  test('the owner adds, reorders and hides cuts; customers only see shown ones', async () => {
    const s = setup(), o = await s.owner(), before = (await s.call('GET', 'config')).body.styles
    const made = (await s.call('PUT', 'owner/styles/new', { name: 'Mullet', serviceId: 'svc1', art: 'quiff' }, o)).body
    expect(made).toMatchObject({ name: 'Mullet', active: true, art: 'quiff' })
    await s.call('PUT', 'owner/styles/' + made.id, { position: 0 }, o)
    expect((await s.call('GET', 'config')).body.styles[0].id).toBe(made.id)
    await s.call('PUT', 'owner/styles/' + before[0].id, { active: false }, o)
    expect((await s.call('GET', 'config')).body.styles.map((x: any) => x.id)).not.toContain(before[0].id)
    expect((await s.call('PUT', 'owner/styles/new', { name: 'X', serviceId: 'gone' }, o)).body.error).toBe('service')
  })
  test('removing a service moves its cuts to another one', async () => {
    const s = setup(), o = await s.owner(); await s.call('DELETE', 'owner/services/svc2', undefined, o)
    const d = await db(s); expect(d.styles.every(x => d.services.some(v => v.id === x.serviceId))).toBe(true)
  })
})

describe('coming with others', () => {
  const guests = [{ name: 'Adam', serviceIds: ['svc1'] }, { name: 'Yazan', serviceIds: ['svc3'] }]
  test('everyone sits one after another in the same chair, each with a code', async () => {
    const s = setup(), r = await s.book({ guests })
    expect(r.status).toBe(201)
    const all = (await db(s)).bookings
    expect(all.map(b => [b.name, b.start, b.end, b.barberId])).toEqual([['Sami', 600, 630, 'b1'], ['Adam', 630, 660, 'b1'], ['Yazan', 660, 680, 'b1']])
    expect(new Set(all.map(b => b.code)).size).toBe(3); expect(new Set(all.map(b => b.group)).size).toBe(1)
    expect(r.body.party.map((x: any) => x.name)).toEqual(['Sami', 'Adam', 'Yazan'])
  })
  test('if the whole stretch does not fit, nobody is booked', async () => {
    const s = setup(); await s.book({ phone: '0597777777', start: 645 })
    const r = await s.book({ guests }); expect(r).toMatchObject({ status: 409, body: { error: 'taken' } })
    expect((await db(s)).bookings).toHaveLength(1)
  })
  test('free times count the same service twice for two people', async () => {
    const s = setup(); await s.book({ phone: '0597777777', start: 660 })
    const starts = (await s.call('GET', `slots?services=svc1&barber=b1&date=${TOMORROW}&length=60`)).body.map((x: any) => x.start)
    expect(starts).toContain(600); expect(starts).not.toContain(615)
  })
  test('one can cancel alone, or everyone at once', async () => {
    const s = setup(), r = await s.book({ guests }), { code, phone } = r.body.booking
    await s.call('POST', 'my/cancel', { code: r.body.party[1].code, phone })
    expect((await db(s)).bookings.map(b => b.status)).toEqual(['booked', 'cancelled', 'booked'])
    await s.call('POST', 'my/cancel', { code, phone, everyone: true })
    expect((await db(s)).bookings.every(b => b.status === 'cancelled')).toBe(true)
  })
  test('a group is one booking against the limit, and four people is the most', async () => {
    const s = setup(); await s.book({ guests }); await s.book({ start: 720 })
    expect((await s.book({ start: 780 })).status).toBe(201); expect((await s.book({ start: 840 })).body.error).toBe('tooMany')
    expect((await setup().book({ guests: [...guests, ...guests] })).body.error).toBe('tooManyPeople')
  })
  test('only one text goes out for a group, and stamps belong to the person who booked', async () => {
    const s = setup({ smsOn: true }), o = await s.owner(); await s.book({ guests })
    expect(s.sent).toHaveLength(1)
    const adam = (await db(s)).bookings[1]
    await s.call('POST', 'staff/bookings/' + adam.id, { action: 'finish', payment: { amount: 60, tip: 0, method: 'cash' } }, o)
    expect((await db(s)).customers.find(c => c.id === adam.customerId)).toMatchObject({ visits: 1, stamps: 1 })
  })
})

describe('standing appointments', () => {
  const add = (s: S, token: string, over: object) => s.call('POST', 'staff/bookings', { name: 'Sami', phone: '0591234567', serviceIds: ['svc1'], barberId: 'b1', date: TODAY, start: 600, lang: 'en', note: '', ...over }, token)
  test('every two weeks, skipping a date that is taken, and saying which', async () => {
    const s = setup(), o = await s.owner(), clash = addDays(TODAY, 14)
    await add(s, o, { date: clash, start: 615, name: 'Omar', phone: '0597777777' })
    const r = await add(s, o, { repeat: { weeks: 2, times: 4 } })
    expect(r.body.skipped).toEqual([clash])
    expect((await db(s)).bookings.filter(b => b.name === 'Sami').map(b => b.date)).toEqual([TODAY, addDays(TODAY, 28), addDays(TODAY, 42)])
  })
  test('skips days the shop is closed', async () => {
    const s = setup(), o = await s.owner(), hours = (await db(s)).settings.hours.map((h, i) => ({ ...h, closed: i === 2 }))
    await s.call('PUT', 'owner/settings', { hours }, o)
    expect((await add(s, o, { repeat: { weeks: 1, times: 3 } })).body.skipped).toHaveLength(2)
  })
  test('the first date must be free', async () => {
    const s = setup(), o = await s.owner(); await add(s, o, { name: 'Omar', phone: '0597777777' })
    expect((await add(s, o, { repeat: { weeks: 1, times: 3 } })).body.error).toBe('taken'); expect((await db(s)).bookings).toHaveLength(1)
  })
})

test('days off over a range close each day, up to a month', async () => {
  const s = setup(), o = await s.owner(), until = addDays(TOMORROW, 4)
  const r = await s.call('POST', 'staff/blocks', { barberId: 'b1', date: TOMORROW, until, start: 0, end: 1440, reason: 'Travel' }, o)
  expect(r.status).toBe(201); expect((await db(s)).blocks).toHaveLength(5)
  expect((await s.book({ date: until })).body.error).toBe('taken')
  expect((await s.call('POST', 'staff/blocks', { barberId: 'b1', date: TOMORROW, until: addDays(TOMORROW, 60), start: 0, end: 1440 }, o)).body.error).toBe('tooLong')
})

describe('changing plans made together or in a series', () => {
  const guests = [{ name: 'Adam', serviceIds: ['svc1'] }]
  test('the whole group can move together, even over its own old time', async () => {
    const s = setup(), { code, phone } = (await s.book({ guests })).body.booking
    const r = await s.call('POST', 'my/move', { code, phone, date: TOMORROW, start: 630, everyone: true })
    expect(r.status).toBe(200); expect((await db(s)).bookings.map(b => [b.start, b.end])).toEqual([[630, 660], [660, 690]])
  })
  test('a group gets one reminder', async () => {
    const s = setup({ smsOn: true }); await s.book({ guests }); s.sent.length = 0
    s.setNow(new Date('2026-01-07T07:00:00Z')); await s.api.tick(); s.setNow(new Date('2026-01-07T07:40:00Z')); await s.api.tick()
    expect(s.sent).toHaveLength(1)
  })
  test('stopping a standing appointment clears the later dates and leaves the earlier ones', async () => {
    const s = setup(), o = await s.owner()
    await s.call('POST', 'staff/bookings', { name: 'Sami', phone: '0591234567', serviceIds: ['svc1'], barberId: 'b1', date: TODAY, start: 600, repeat: { weeks: 1, times: 4 } }, o)
    const second = (await db(s)).bookings[1]
    await s.call('POST', 'staff/bookings/' + second.id, { action: 'cancel', later: true }, o)
    expect((await db(s)).bookings.map(b => b.status)).toEqual(['booked', 'cancelled', 'cancelled', 'cancelled'])
  })
  test('a time off is taken back in one go', async () => {
    const s = setup(), o = await s.owner()
    await s.call('POST', 'staff/blocks', { barberId: 'b1', date: TOMORROW, until: addDays(TOMORROW, 3), start: 0, end: 1440 }, o)
    const { range } = (await db(s)).blocks[0]; await s.call('DELETE', 'staff/blocks/' + range, undefined, o)
    expect((await db(s)).blocks).toHaveLength(0)
  })
})
