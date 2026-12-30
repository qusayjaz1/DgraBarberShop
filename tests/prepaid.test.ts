import { describe, expect, test } from 'vitest'
import { loadDatabase } from '../server/db.ts'
import { setup, TODAY, TOMORROW } from './helpers.ts'

type S = ReturnType<typeof setup>
/** Five classic haircuts (60 each) for 240. */
const offer = async (s: S, pack: unknown = { visits: 5, price: 240 }) => { const o = await s.owner(); const r = await s.call('PUT', 'owner/services/svc1', { pack }, o); return { o, r } }
const sell = (s: S, o: string, more = {}) => s.call('POST', 'staff/gifts', { serviceId: 'svc1', amount: 240, method: 'cash', name: 'Sami', phone: '0591234567', ...more }, o)
const visit = async (s: S, o: string, code: string, over = {}) => {
  const b = (await s.call('POST', 'staff/bookings', { name: 'Sami', phone: '0591234567', serviceIds: ['svc1'], barberId: 'b1', date: TODAY, start: 600, ...over }, o)).body.booking
  return { id: b.id, r: await s.call('POST', 'staff/bookings/' + b.id, { action: 'finish', payment: { amount: b.price, method: 'cash', giftCode: code } }, o) }
}
const card = async (s: S) => (await loadDatabase(s.store)).db.giftCards[0]
const taken = async (s: S, o: string) => (await s.call('GET', 'staff/state', undefined, o)).body.taken
const report = async (s: S, o: string) => (await s.call('GET', `staff/report?from=${TODAY}&to=${TODAY}`, undefined, o)).body

describe('a prepaid card', () => {
  test('is offered by the owner, and customers see the offer', async () => {
    const s = setup(), { r } = await offer(s)
    expect(r.status).toBe(200)
    expect((await s.call('GET', 'config')).body.services[0].pack).toEqual({ visits: 5, price: 240 })
  })
  test('refuses an offer that makes no sense, and can be taken away', async () => {
    const s = setup(), { o } = await offer(s)
    for (const pack of [{ visits: 1, price: 50 }, { visits: 5, price: 3 }, { visits: 50, price: 500 }, { visits: 5 }]) expect((await s.call('PUT', 'owner/services/svc1', { pack }, o)).body.error).toBe('pack')
    expect((await s.call('PUT', 'owner/services/svc1', { price: 65 }, o)).body.pack).toEqual({ visits: 5, price: 240 })
    expect((await s.call('PUT', 'owner/services/svc1', { pack: null }, o)).body.pack).toBeUndefined()
    expect((await sell(s, o)).status).toBe(400)
  })
  test('is money on the day it is sold', async () => {
    const s = setup(), { o } = await offer(s), { card: c } = (await sell(s, o)).body
    expect(c).toMatchObject({ amount: 240, balance: 240, pass: { serviceId: 'svc1', visits: 5, left: 5, name: 'Classic haircut' } })
    expect(await taken(s, o)).toBe(240)
  })
  test('is not sold for a sum the desk was not shown', async () => {
    const s = setup(), { o } = await offer(s)
    expect((await sell(s, o, { amount: 200 })).body.error).toBe('priceChanged')
  })
  test('pays one visit each time, and nothing more comes into the till', async () => {
    const s = setup(), { o } = await offer(s), code = (await sell(s, o)).body.card.code, { r, id } = await visit(s, o, code)
    expect(r.status).toBe(200)
    const b = (await loadDatabase(s.store)).db.bookings.find(x => x.id === id)!
    expect(b.payment).toMatchObject({ amount: 48, gift: { code, amount: 48, visit: true } })
    expect(await card(s)).toMatchObject({ balance: 192, pass: { left: 4 } })
    expect(await taken(s, o)).toBe(240)
    expect(await report(s, o)).toMatchObject({ revenue: 48, giftSold: 240, giftUsed: 48, byMethod: { cash: 240 } })
  })
  test('leaves the rest of the visit to pay', async () => {
    const s = setup(), { o } = await offer(s), code = (await sell(s, o)).body.card.code
    await visit(s, o, code, { serviceIds: ['svc1', 'svc3'] })
    expect((await loadDatabase(s.store)).db.bookings[0].payment!.amount).toBe(88)
    expect(await taken(s, o)).toBe(280)
  })
  test('ends at nothing even when the price does not divide', async () => {
    const s = setup(), { o } = await offer(s, { visits: 3, price: 100 }), code = (await sell(s, o, { amount: 100 })).body.card.code
    for (const start of [600, 700, 800]) expect((await visit(s, o, code, { start })).r.status).toBe(200)
    expect(await card(s)).toMatchObject({ balance: 0, pass: { left: 0 } })
    expect((await loadDatabase(s.store)).db.bookings.map(b => b.payment!.amount)).toEqual([33, 33, 34])
    expect((await visit(s, o, code, { start: 900 })).r.body.error).toBe('giftCode')
  })
  test('gives the visit back when it is undone', async () => {
    const s = setup(), { o } = await offer(s), code = (await sell(s, o)).body.card.code, { id } = await visit(s, o, code)
    await s.call('POST', 'staff/bookings/' + id, { action: 'undo' }, o)
    expect(await card(s)).toMatchObject({ balance: 240, pass: { left: 5 } })
  })
  test('is only for its own service, and not on top of a deposit', async () => {
    const s = setup(), { o } = await offer(s), code = (await sell(s, o)).body.card.code
    expect((await visit(s, o, code, { serviceIds: ['svc3'] })).r.body.error).toBe('passService')
    const b = (await s.call('POST', 'staff/bookings', { name: 'S', phone: '0591234567', serviceIds: ['svc1'], barberId: 'b1', date: TODAY, start: 700 }, o)).body.booking
    await s.call('POST', 'staff/bookings/' + b.id, { action: 'deposit', amount: 20, method: 'cash' }, o)
    expect((await s.call('POST', 'staff/bookings/' + b.id, { action: 'finish', payment: { amount: 60, giftCode: code } }, o)).body.error).toBe('passDeposit')
    expect((await card(s)).pass!.left).toBe(5)
  })
  test('works with a barber who asks more', async () => {
    const s = setup(), { o } = await offer(s), code = (await sell(s, o)).body.card.code
    await s.call('PUT', 'owner/barbers/b2', { own: { svc1: { price: 90 } } }, o)
    await visit(s, o, code, { barberId: 'b2' })
    expect((await loadDatabase(s.store)).db.bookings[0].payment!.amount).toBe(48)
  })
  test('shows at the desk for that client, and to a barber only for their own clients and without the money', async () => {
    const s = setup(), { o } = await offer(s), b = await s.barber(o, 'b1'), other = await s.barber(o, 'b2', '553311')
    const code = (await sell(s, o)).body.card.code; await s.book()
    const list = async (t: string) => (await s.call('GET', 'staff/state', undefined, t)).body.passes
    expect(await list(o)).toEqual([{ code, customerId: '972591234567', serviceId: 'svc1', visits: 5, left: 5 }])
    expect(await list(b)).toEqual(await list(o)); expect(await list(other)).toEqual([])
  })
  test('can be given back for what is left, on the day that happens', async () => {
    const s = setup(), { o } = await offer(s), { card: c } = (await sell(s, o)).body; await visit(s, o, c.code)
    s.setNow(new Date(`${TOMORROW}T10:00:00+02:00`))
    const b = await s.barber(o)
    expect((await s.call('POST', `owner/gifts/${c.id}/refund`, { method: 'cash' }, b)).status).toBe(403)
    expect((await s.call('POST', `owner/gifts/${c.id}/refund`, { method: 'cash', amount: 100 }, o)).body.error).toBe('giftChanged')
    expect((await s.call('POST', `owner/gifts/${c.id}/refund`, { method: 'cash', amount: 192 }, o)).status).toBe(200)
    expect(await card(s)).toMatchObject({ balance: 0, pass: { left: 0 }, refunds: [{ date: TOMORROW, amount: 192, method: 'cash' }] })
    expect(await taken(s, o)).toBe(-192)
    expect(await report(s, o)).toMatchObject({ giftSold: 240 })
    expect((await s.call('GET', `staff/report?from=${TOMORROW}&to=${TOMORROW}`, undefined, o)).body).toMatchObject({ giftSold: -192, byMethod: { cash: -192 } })
    expect((await s.call('POST', `owner/gifts/${c.id}/refund`, { method: 'cash', amount: 0 }, o)).body.error).toBe('giftUsed')
  })
  test('keeps its service from being removed while visits are left', async () => {
    const s = setup(), { o } = await offer(s); await sell(s, o)
    expect((await s.call('DELETE', 'owner/services/svc1', undefined, o)).body.error).toBe('servicePass')
  })
  test('forgets who bought it when the client asks to be forgotten', async () => {
    const s = setup(), { o } = await offer(s), code = (await sell(s, o)).body.card.code; await visit(s, o, code)
    expect((await s.call('DELETE', 'owner/customers/972591234567', undefined, o)).status).toBe(200)
    expect(JSON.stringify(await card(s))).not.toMatch(/Sami|591234567/)
    expect((await card(s)).pass!.left).toBe(4)
  })
})
