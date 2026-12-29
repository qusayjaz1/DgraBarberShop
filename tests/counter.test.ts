import { describe, expect, test } from 'vitest'
import type { Database } from '../shared/types.ts'
import { loadDatabase } from '../server/db.ts'
import { setup, TODAY } from './helpers.ts'

type S = ReturnType<typeof setup>
const db = async (s: S) => (await s.store.get<Database>('db'))!.value
const product = (s: S, o: string, over: object = {}) => s.call('PUT', 'owner/products/new', { name: 'Clay', price: 45, stock: 3, lowAt: 1, ...over }, o).then(r => r.body)
const visit = (s: S, o: string, over: object = {}) => s.call('POST', 'staff/bookings', { name: 'Sami', phone: '0591234567', serviceIds: ['svc1'], barberId: 'b1', date: TODAY, start: 600, ...over }, o).then(r => r.body.booking)
const act = (s: S, o: string, id: string, body: object) => s.call('POST', 'staff/bookings/' + id, body, o)
const report = (s: S, o: string) => s.call('GET', `staff/report?from=${TODAY}&to=${TODAY}`, undefined, o).then(r => r.body)

describe('products', () => {
  test('selling at checkout takes money and stock; undo gives the stock back', async () => {
    const s = setup(), o = await s.owner(), p = await product(s, o), b = await visit(s, o)
    await act(s, o, b.id, { action: 'finish', payment: { amount: 60, tip: 5, method: 'card' }, products: [{ id: p.id, qty: 2 }] })
    let d = await db(s); expect(d.products[0].stock).toBe(1); expect(d.sales).toHaveLength(1); expect(d.sales[0]).toMatchObject({ amount: 90, method: 'card', bookingId: b.id, barberId: 'b1' })
    expect(await report(s, o)).toMatchObject({ revenue: 60, products: 90, byMethod: { cash: 0, card: 155, transfer: 0 } })
    await act(s, o, b.id, { action: 'undo' })
    d = await db(s); expect(d.products[0].stock).toBe(3); expect(d.sales).toHaveLength(0)
  })
  test('the last one can be sold once, even from two phones at the same moment', async () => {
    const s = setup(), o = await s.owner(), p = await product(s, o, { stock: 1 })
    const both = await Promise.all([1, 2].map(() => s.call('POST', 'staff/sales', { products: [{ id: p.id, qty: 1 }], method: 'cash' }, o)))
    expect(both.map(r => r.status).sort()).toEqual([201, 409]); expect(both.find(r => r.status === 409)!.body.error).toBe('outOfStock')
    expect((await db(s)).products[0].stock).toBe(0)
  })
  test('a checkout with too few in stock changes nothing', async () => {
    const s = setup(), o = await s.owner(), p = await product(s, o), b = await visit(s, o)
    expect((await act(s, o, b.id, { action: 'finish', payment: { amount: 60, method: 'cash' }, products: [{ id: p.id, qty: 9 }] })).body.error).toBe('outOfStock')
    expect((await db(s)).bookings[0].status).toBe('booked')
  })
  test('customers see shown products and whether they are in stock, never the count or the cost', async () => {
    const s = setup(), o = await s.owner(); await product(s, o, { cost: 20 }); await product(s, o, { name: 'Oil', active: false }); await product(s, o, { name: 'Comb', stock: 0 })
    const list = (await s.call('GET', 'config')).body.products
    expect(list.map((p: any) => [p.name, p.inStock])).toEqual([['Clay', true], ['Comb', false]]); expect(JSON.stringify(list)).not.toMatch(/stock":|cost/)
  })
  test('a barber can sell but cannot edit products or see their cost', async () => {
    const s = setup(), o = await s.owner(), p = await product(s, o, { cost: 20 }), b = await s.barber(o)
    expect((await s.call('POST', 'staff/sales', { products: [{ id: p.id, qty: 1 }], method: 'cash' }, b)).status).toBe(201)
    expect((await s.call('PUT', 'owner/products/' + p.id, { price: 1 }, b)).status).toBe(403)
    expect((await s.call('GET', 'staff/state', undefined, b)).body.products[0].cost).toBe(0)
  })
  test('a sale at the counter can be taken back', async () => {
    const s = setup(), o = await s.owner(), p = await product(s, o)
    const sale = (await s.call('POST', 'staff/sales', { products: [{ id: p.id, qty: 2 }], method: 'cash' }, o)).body.sale
    expect((await s.call('DELETE', 'staff/sales/' + sale.id, undefined, o)).status).toBe(200)
    const d = await db(s); expect(d.products[0].stock).toBe(3); expect(d.sales).toHaveLength(0)
  })
})

describe('gift cards', () => {
  const sell = (s: S, o: string, amount = 100) => s.call('POST', 'staff/gifts', { amount, name: 'Rami', method: 'cash' }, o).then(r => r.body.card)
  test('money counts when the card is sold, not again when it is used', async () => {
    const s = setup(), o = await s.owner(), card = await sell(s, o), b = await visit(s, o)
    expect(card.code).toMatch(/^[A-Z0-9]{8}$/)
    await act(s, o, b.id, { action: 'finish', payment: { amount: 60, tip: 0, method: 'cash', giftCode: card.code } })
    expect((await db(s)).giftCards[0].balance).toBe(40)
    const r = await report(s, o); expect(r).toMatchObject({ revenue: 60, giftSold: 100, giftUsed: 60, byMethod: { cash: 100, card: 0, transfer: 0 } }); expect(r.byBarber[0].commission).toBe(30)
  })
  test('a small card covers part and the rest is paid normally; undo restores it', async () => {
    const s = setup(), o = await s.owner(), card = await sell(s, o, 25), b = await visit(s, o)
    await act(s, o, b.id, { action: 'finish', payment: { amount: 60, tip: 10, method: 'card', giftCode: card.code.toLowerCase() } })
    const d = await db(s); expect(d.giftCards[0].balance).toBe(0); expect(d.bookings[0].payment).toMatchObject({ amount: 60, gift: { code: card.code, amount: 25 } })
    expect((await report(s, o)).byMethod).toEqual({ cash: 25, card: 45, transfer: 0 })
    await act(s, o, b.id, { action: 'undo' }); expect((await db(s)).giftCards[0].balance).toBe(25)
  })
  test('a wrong or empty card is refused before anything is saved', async () => {
    const s = setup(), o = await s.owner(), b = await visit(s, o)
    expect((await act(s, o, b.id, { action: 'finish', payment: { amount: 60, method: 'cash', giftCode: 'NOPE1234' } })).body.error).toBe('giftCode')
    expect((await db(s)).bookings[0].status).toBe('booked')
  })
  test('barbers can check a balance by code but do not get the list', async () => {
    const s = setup(), o = await s.owner(), card = await sell(s, o), b = await s.barber(o)
    expect((await s.call('GET', 'staff/state', undefined, b)).body.giftCards).toEqual([])
    expect((await s.call('GET', 'staff/gifts/' + card.code, undefined, b)).body).toMatchObject({ balance: 100 })
    expect((await s.call('GET', 'staff/gifts/' + card.code)).status).toBe(401)
  })
})

describe('expenses and what is left', () => {
  test('the shop keeps services and products after pay and expenses', async () => {
    const s = setup(), o = await s.owner(), p = await product(s, o, { cost: 20 }), b = await visit(s, o)
    await act(s, o, b.id, { action: 'finish', payment: { amount: 60, tip: 5, method: 'cash' }, products: [{ id: p.id, qty: 1 }] })
    const e = (await s.call('POST', 'owner/expenses', { date: TODAY, amount: 15, label: 'Blades' }, o)).body
    // 60 + 45 - 20 cost - 30 pay - 15 expenses
    expect(await report(s, o)).toMatchObject({ expenses: 15, productCost: 20, kept: 40 })
    expect((await s.call('DELETE', 'owner/expenses/' + e.id, undefined, o)).status).toBe(200); expect((await report(s, o)).kept).toBe(55)
  })
  test('a barber report has none of the shop money', async () => {
    const s = setup(), o = await s.owner(), b = await s.barber(o)
    await s.call('POST', 'owner/expenses', { date: TODAY, amount: 15, label: 'Blades' }, o)
    expect(await report(s, b)).toMatchObject({ expenses: 0, kept: 0, giftSold: 0, productCost: 0 }); expect((await s.call('POST', 'owner/expenses', { date: TODAY, amount: 1, label: 'x' }, b)).status).toBe(403)
  })
  test('an expense needs an amount and a name', async () => {
    const s = setup(), o = await s.owner()
    expect((await s.call('POST', 'owner/expenses', { date: TODAY, amount: 0, label: 'x' }, o)).body.error).toBe('amount'); expect((await s.call('POST', 'owner/expenses', { date: TODAY, amount: 5, label: '' }, o)).body.error).toBe('name')
  })
})

test('old sales move to the archive and still count in reports', async () => {
  const s = setup(), o = await s.owner(), p = await product(s, o)
  await s.call('POST', 'staff/sales', { products: [{ id: p.id, qty: 1 }], method: 'cash' }, o)
  s.setNow(new Date('2026-06-20T08:00:00Z')); await s.api.tick()
  expect((await db(s)).sales).toHaveLength(0)
  const later = (await s.call('POST', 'auth/login', { who: 'owner', pin: '482913' })).body.token
  expect((await report(s, later)).products).toBe(45)
})
test('adding stock counts from what is there now, and an unused gift card can be removed', async () => {
  const s = setup(), o = await s.owner(), p = await product(s, o)
  await s.call('POST', 'staff/sales', { products: [{ id: p.id, qty: 1 }], method: 'cash' }, o)
  expect((await s.call('PUT', 'owner/products/' + p.id, { addStock: 10 }, o)).body.stock).toBe(12)
  const card = (await s.call('POST', 'staff/gifts', { amount: 50, name: 'Rami', method: 'cash' }, o)).body.card
  expect((await s.call('DELETE', 'owner/gifts/' + card.id, undefined, o)).status).toBe(200)
})

test('saving a form keeps the picture it was opened with, and still refuses pictures from elsewhere', async () => {
  const s = setup(), o = await s.owner(), { id } = (await s.call('PUT', 'owner/products/new', { name: 'Clay', price: 45, stock: 5 }, o)).body
  const { db, etag } = await loadDatabase(s.store), kept = 'data:image/svg+xml,sample'
  db.products[0].photo = db.barbers[0].photo = db.styles[0].photo = kept; await s.store.set('db', db, etag)
  const put = async (path: string, photo: string) => (await s.call('PUT', path, { name: 'Same', photo }, o)).body.photo
  for (const path of ['owner/products/' + id, 'owner/barbers/' + db.barbers[0].id, 'owner/styles/' + db.styles[0].id]) {
    expect(await put(path, kept), path).toBe(kept); expect(await put(path, 'https://elsewhere.example/x.png'), path).toBe('')
  }
})
