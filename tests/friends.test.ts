import { describe, expect, test } from 'vitest'
import { loadDatabase } from '../server/db.ts'
import { phone, setup, TODAY, TOMORROW } from './helpers.ts'

type S = ReturnType<typeof setup>
const HOST = '0591234567', NEW = '0597777777'
/** Sami has a booking and a link of his own. A friend who comes is worth 20 off. */
const invite = async (s: S) => {
  const o = await s.owner(); await s.call('PUT', 'owner/settings', { friendOff: 20 }, o)
  const b = (await s.book()).body.booking, r = await s.call('POST', 'my/friend', { code: b.code, phone: HOST })
  return { o, mine: { code: b.code, phone: HOST }, r, code: r.body.friend?.code as string }
}
const db = async (s: S) => (await loadDatabase(s.store)).db
const act = (s: S, o: string, id: string, body: object) => s.call('POST', 'staff/bookings/' + id, body, o)
const finish = (s: S, o: string, id: string, payment: object = {}) => act(s, o, id, { action: 'finish', payment: { amount: 60, method: 'cash', ...payment } })
const friend = async (s: S, code: string, over = {}) => { await s.book({ name: 'New', phone: NEW, start: 720, friend: code, ...over }); return (await db(s)).bookings.at(-1)! }
const waiting = async (s: S, mine: object) => (await s.call('POST', 'my/find', mine)).body.friend.waiting
/** The host at the desk today, and the friend has been. */
const earned = async (s: S) => {
  const x = await invite(s); await finish(s, x.o, (await friend(s, x.code)).id)
  const id = (await s.call('POST', 'staff/bookings', { name: 'Sami', phone: HOST, serviceIds: ['svc1'], barberId: 'b1', date: TODAY, start: 600 }, x.o)).body.booking.id as string
  return { ...x, id }
}

describe('bring a friend', () => {
  test('is off until the owner says what it is worth', async () => {
    const s = setup(), b = (await s.book()).body
    expect(b.friend).toBeNull()
    expect((await s.call('POST', 'my/friend', { code: b.booking.code, phone: HOST })).status).toBe(409)
  })
  test('gives one link, which is not the code of a booking', async () => {
    const s = setup(), { code, r, mine } = await invite(s)
    expect(r.body.friend).toEqual({ off: 20, code, waiting: [] })
    expect(code).toMatch(/^[A-Z0-9]{8}$/); expect((await db(s)).bookings.some(b => b.code === code)).toBe(false)
    expect((await s.call('POST', 'my/friend', mine)).body.friend.code).toBe(code)
    expect((await s.call('POST', 'my/friend', { ...mine, phone: NEW })).status).toBe(404)
  })
  test('thanks the host once the friend has been and paid, not before', async () => {
    const s = setup(), { o, code, mine } = await invite(s), b = await friend(s, code)
    expect(b.friend).toEqual({ code, amount: 20 }); expect(await waiting(s, mine)).toEqual([])
    await finish(s, o, b.id)
    expect(await waiting(s, mine)).toEqual([20])
  })
  test('keeps what was promised when the owner changes it later', async () => {
    const s = setup(), { o, code, mine } = await invite(s), b = await friend(s, code)
    await s.call('PUT', 'owner/settings', { friendOff: 0 }, o); await finish(s, o, b.id)
    expect(await waiting(s, mine)).toEqual([20])
  })
  test('counts for people who are new here only', async () => {
    const s = setup(), { code } = await invite(s)
    await s.book({ name: 'Old', phone: NEW, start: 660 })
    expect((await friend(s, code)).friend).toBeUndefined()
    await s.book({ start: 780, friend: code }); expect((await db(s)).bookings.at(-1)!.friend).toBeUndefined() // his own link
    expect((await s.book({ name: 'X', phone: '0598888888', start: 840, friend: 'NOSUCH22' })).status).toBe(201)
    expect((await db(s)).bookings.at(-1)!.friend).toBeUndefined()
  })
  test('still counts when the friend cancelled and booked again', async () => {
    const s = setup(), { code } = await invite(s), b = await friend(s, code)
    await s.call('POST', 'my/cancel', { code: b.code, phone: NEW })
    expect((await friend(s, code, { start: 780 })).friend).toEqual({ code, amount: 20 })
  })
  test('gives nothing for a visit nobody paid for', async () => {
    const s = setup(), { o, code, mine } = await invite(s), b = await friend(s, code)
    await finish(s, o, b.id, { amount: 0 }); expect(await waiting(s, mine)).toEqual([])
    await act(s, o, b.id, { action: 'undo' }); await act(s, o, b.id, { action: 'noshow' }); expect(await waiting(s, mine)).toEqual([])
  })
  test('goes when the visit is undone, and never comes twice', async () => {
    const s = setup(), { o, code, mine } = await invite(s), b = await friend(s, code)
    await finish(s, o, b.id); await act(s, o, b.id, { action: 'undo' }); expect(await waiting(s, mine)).toEqual([])
    await finish(s, o, b.id); expect(await waiting(s, mine)).toEqual([20])
  })
  test('comes off the next visit, once', async () => {
    const s = setup(), { o, id, mine } = await earned(s)
    expect((await finish(s, o, id, { reward: true })).status).toBe(200)
    expect((await db(s)).bookings.find(b => b.id === id)!.payment).toMatchObject({ amount: 40, reward: 20 })
    expect(await waiting(s, mine)).toEqual([])
    const again = (await db(s)).bookings.find(b => b.customerId && b.status === 'booked')!
    expect((await finish(s, o, again.id, { reward: true })).body.error).toBe('noReward')
  })
  test('is given back when that visit is undone, and stays used when only the friend’s is', async () => {
    const s = setup(), { o, id, mine } = await earned(s), theirs = (await db(s)).bookings.find(b => b.friend)!
    await finish(s, o, id, { reward: true })
    await act(s, o, theirs.id, { action: 'undo' }); await finish(s, o, theirs.id); expect(await waiting(s, mine)).toEqual([])
    await act(s, o, id, { action: 'undo' }); expect(await waiting(s, mine)).toEqual([20])
  })
  test('takes off no more than there is to pay, and leaves a deposit whole', async () => {
    const s = setup(), { o, id } = await earned(s)
    await act(s, o, id, { action: 'deposit', amount: 50, method: 'cash' })
    await finish(s, o, id, { reward: true })
    expect((await db(s)).bookings.find(b => b.id === id)!.payment).toMatchObject({ amount: 50, reward: 10 })
  })
  test('is not mixed with a free cut', async () => {
    const s = setup(), { o, id } = await earned(s)
    await s.call('PUT', 'owner/settings', { loyaltyEvery: 1 }, o)
    const other = (await s.call('POST', 'staff/bookings', { name: 'Sami', phone: HOST, serviceIds: ['svc1'], barberId: 'b1', date: TODAY, start: 700 }, o)).body.booking.id
    await finish(s, o, other)
    expect((await finish(s, o, id, { reward: true, free: true })).body.error).toBe('noReward')
  })
  test('tells a phone the host turned on', async () => {
    const s = setup(), { o, code, mine } = await invite(s)
    await s.call('POST', 'push', { sub: phone('samis'), lang: 'ar', tickets: [mine] }); s.rang.length = 0
    await finish(s, o, (await friend(s, code)).id)
    expect(s.rang).toHaveLength(1); expect(s.rang[0]).toMatchObject({ to: 'samis', url: '/my?code=' + mine.code })
  })
  test('never shows the friend who sent the link, nor a barber somebody else’s client', async () => {
    const s = setup(), { o, code } = await invite(s)
    const r = await s.book({ name: 'New', phone: NEW, start: 720, barberId: 'b2', friend: code })
    expect(JSON.stringify(r.body)).not.toContain('1234567'); expect(JSON.stringify(r.body)).not.toContain('Sami')
    const b2 = await s.barber(o, 'b2')
    expect(JSON.stringify((await s.call('GET', 'staff/state', undefined, b2)).body)).not.toContain('91234567')
  })
  test('counts friends and picture cards among the links', async () => {
    const s = setup(), o = await s.owner()
    await s.book({ via: 'friend' }); await s.book({ via: 'card', phone: NEW, start: 700 + 20 })
    expect((await s.call('GET', `staff/report?from=${TODAY}&to=${TOMORROW}`, undefined, o)).body.byVia).toMatchObject({ friend: 1, card: 1 })
  })
})
