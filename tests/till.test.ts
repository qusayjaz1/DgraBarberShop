import { describe, expect, test } from 'vitest'
import { loadDatabase } from '../server/db.ts'
import { setup, TODAY, TOMORROW } from './helpers.ts'

type S = ReturnType<typeof setup>
type M = 'cash' | 'card' | 'transfer'
const db = async (s: S) => (await loadDatabase(s.store)).db
const start = async () => { const s = setup(), o = await s.owner(); await s.call('PUT', 'owner/products/p1', { name: 'Clay', price: 40, cost: 10, stock: 9 }, o); return { s, o } }
let n = 0
const visit = async (s: S, o: string, amount: number, method: M = 'cash', tip = 0, extra = {}) => {
  const r = await s.call('POST', 'staff/bookings', { name: 'Sami', phone: '0591234567', serviceIds: ['svc1'], barberId: 'b1', date: TODAY, start: 540 + n++ % 12 * 45 }, o), id = r.body.booking.id as string
  expect((await s.call('POST', 'staff/bookings/' + id, { action: 'finish', payment: { amount, tip, method, ...extra } }, o)).status).toBe(200); return id
}
const look = async (s: S, o: string, date = TODAY) => (await s.call('GET', 'owner/till?date=' + date, undefined, o)).body
const close = (s: S, o: string, body: object, date = TODAY) => s.call('PUT', 'owner/till/' + date, { opening: 0, out: 0, tipsIn: true, counted: 0, left: 0, note: '', ...body }, o)

describe('what should be in the till', () => {
  test('is cash only, from everything the shop sells', async () => {
    const { s, o } = await start()
    await visit(s, o, 60, 'cash', 10); await visit(s, o, 80, 'card', 5); await visit(s, o, 50, 'transfer')
    await s.call('POST', 'staff/gifts', { amount: 100, name: 'Rami', method: 'cash' }, o)
    const t = await look(s, o)
    expect(t).toMatchObject({ date: TODAY, cash: 160, tips: 10, card: 85, transfer: 50, spent: 0, opening: 0, closing: null })
    expect((await s.call('GET', 'staff/state', undefined, o)).body.taken).toBe(160 + 10 + 85 + 50)
  })
  test('counts a gift card once: when it is sold, not when it is used', async () => {
    const { s, o } = await start(); await s.call('POST', 'staff/gifts', { amount: 100, name: 'Rami', method: 'cash' }, o)
    await visit(s, o, 60, 'cash', 0, { giftCode: (await db(s)).giftCards[0].code }); expect((await look(s, o)).cash).toBe(100)
  })
  test('is less after money was given back, and after something was paid from the till', async () => {
    const { s, o } = await start(); await s.call('POST', 'staff/gifts', { amount: 100, name: 'Rami', method: 'card' }, o); await visit(s, o, 200)
    await s.call('POST', `owner/gifts/${(await db(s)).giftCards[0].id}/refund`, { amount: 100, method: 'cash' }, o)
    await s.call('POST', 'owner/expenses', { date: TODAY, amount: 30, label: 'Coffee', cash: true }, o); await s.call('POST', 'owner/expenses', { date: TODAY, amount: 900, label: 'Rent' }, o)
    expect(await look(s, o)).toMatchObject({ cash: 100, spent: 30, card: 100 })
  })
  test('says how many visits are still open', async () => {
    const { s, o } = await start(), book = (start: number) => s.call('POST', 'staff/bookings', { name: 'Lina', phone: '0597777777', serviceIds: ['svc1'], barberId: 'b1', date: TODAY, start }, o)
    await book(540); await book(900); s.setNow(new Date(`${TODAY}T13:00:00+02:00`))
    expect((await look(s, o)).open).toBe(1) // the one at three is still to come
  })
})

describe('closing the day', () => {
  test('keeps what was counted beside what was expected', async () => {
    const { s, o } = await start(); await visit(s, o, 60, 'cash', 10); await visit(s, o, 80, 'card')
    const r = await close(s, o, { opening: 200, out: 50, counted: 210, left: 150, note: 'Bank', expected: 220 })
    expect(r.status).toBe(200); expect(r.body.closing).toMatchObject({ date: TODAY, opening: 200, cash: 60, tips: 10, tipsIn: true, spent: 0, out: 50, expected: 220, counted: 210, left: 150, card: 80, transfer: 0, note: 'Bank' })
    expect((await s.call('GET', 'staff/state', undefined, o)).body.closings).toHaveLength(1)
  })
  test('leaves tips out when the barbers keep them', async () => {
    const { s, o } = await start(); await visit(s, o, 60, 'cash', 10)
    expect((await close(s, o, { tipsIn: false, counted: 60, expected: 60 })).body.closing.expected).toBe(60)
  })
  test('starts the next day with what stayed, and remembers about tips', async () => {
    const { s, o } = await start(); await visit(s, o, 60); await close(s, o, { tipsIn: false, counted: 60, left: 40, expected: 60 })
    s.setNow(new Date(`${TOMORROW}T19:00:00+02:00`)); expect(await look(s, o, TOMORROW)).toMatchObject({ opening: 40, tipsIn: false, closing: null })
    expect((await look(s, o, TODAY)).opening).toBe(0) // what this day itself started with
  })
  test('can be counted again, and stays one line a day', async () => {
    const { s, o } = await start(); await visit(s, o, 60)
    await close(s, o, { counted: 50, expected: 60 }); await close(s, o, { counted: 60, expected: 60 })
    expect((await db(s)).closings!.map(c => c.counted)).toEqual([60])
  })
  test('stops when a payment came in while counting', async () => {
    const { s, o } = await start(); await visit(s, o, 60); await visit(s, o, 40)
    const r = await close(s, o, { counted: 60, expected: 60 }); expect(r.status).toBe(409); expect(r.body.error).toBe('tillMoved'); expect((await db(s)).closings ?? []).toEqual([])
  })
  test('says when the day changed after it was closed', async () => {
    const { s, o } = await start(); await visit(s, o, 60); await close(s, o, { counted: 60, expected: 60 })
    const list = async () => (await s.call('GET', 'staff/state', undefined, o)).body.closings
    expect((await list())[0].changed).toBe(false); await visit(s, o, 40); expect((await list())[0]).toMatchObject({ changed: true, expected: 60 })
  })
  test('refuses what cannot be', async () => {
    const { s, o } = await start()
    for (const bad of [{ counted: -1 }, { counted: 'x' }, { counted: null }, { counted: 10, left: 11 }, { opening: -5 }, { out: 2_000_000 }]) expect((await close(s, o, { expected: 0, ...bad })).status).toBe(400)
    expect((await close(s, o, { expected: 0 }, TOMORROW)).status).toBe(400); expect((await close(s, o, { expected: 0 }, '2025-12-01')).status).toBe(400); expect((await close(s, o, { expected: 0 }, 'today')).status).toBe(404)
  })
  test('is the owner’s alone', async () => {
    const { s, o } = await start(), b = await s.barber(o); await visit(s, o, 60); await close(s, o, { counted: 60, expected: 60 })
    expect((await s.call('GET', 'owner/till?date=' + TODAY, undefined, b)).status).toBe(403); expect((await close(s, b, { counted: 1, expected: 60 })).status).toBe(403); expect((await close(s, '', {})).status).toBe(401)
    expect((await s.call('GET', 'staff/state', undefined, b)).body).toMatchObject({ closings: [], toClose: '' })
  })
  test('goes into the copy of the data', async () => {
    const { s, o } = await start(); await visit(s, o, 60); await close(s, o, { counted: 55, expected: 60 })
    expect((await s.call('GET', 'owner/copy', undefined, o)).body.closings).toHaveLength(1)
  })
})

describe('the reminder', () => {
  const due = async (s: S, o: string) => (await s.call('GET', 'staff/state', undefined, o)).body.toClose
  const evening = (s: S, day: string, clock: string) => s.setNow(new Date(`${day}T${clock}:00+02:00`))
  test('never comes to a shop that does not count its till', async () => { const { s, o } = await start(); await visit(s, o, 60); evening(s, TODAY, '23:00'); expect(await due(s, o)).toBe('') })
  test('comes at the end of the day, and for yesterday when it was forgotten', async () => {
    const { s, o } = await start(); await visit(s, o, 60); await close(s, o, { counted: 60, expected: 60 }); evening(s, TODAY, '23:00'); expect(await due(s, o)).toBe('')
    evening(s, TOMORROW, '09:00'); expect(await due(s, o)).toBe('') // nothing taken yet
    const id = (await s.call('POST', 'staff/bookings', { name: 'Sami', phone: '0591234567', serviceIds: ['svc1'], barberId: 'b1', date: TOMORROW, start: 600 }, o)).body.booking.id
    await s.call('POST', 'staff/bookings/' + id, { action: 'finish', payment: { amount: 60, method: 'cash' } }, o); evening(s, TOMORROW, '12:00'); expect(await due(s, o)).toBe('')
    evening(s, TOMORROW, '22:30'); expect(await due(s, o)).toBe(TOMORROW); evening(s, '2026-01-08', '08:00'); expect(await due(s, o)).toBe(TOMORROW)
    evening(s, '2026-01-09', '08:00'); expect(await due(s, o)).toBe('') // too long ago to count
  })
})
