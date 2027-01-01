import { describe, expect, test } from 'vitest'
import { loadDatabase } from '../server/db.ts'
import { goalOf } from '../shared/goal.ts'
import type { Booking } from '../shared/types.ts'
import { setup, TODAY } from './helpers.ts'

type S = ReturnType<typeof setup>
const db = async (s: S) => (await loadDatabase(s.store)).db
const visit = (date: string, amount: number, over: Partial<Booking> = {}) => ({ id: date + amount, date, start: 600, end: 630, barberId: 'b1', status: 'done', payment: { amount, tip: 20, method: 'cash', free: false }, ...over }) as Booking
const goal = (s: S, token: string, value: unknown, id = 'b1') => s.call('PUT', 'owner/barbers/' + id, { goal: value }, token)

describe('a goal for the month', () => {
  test('is set by the owner and taken away with nought', async () => {
    const s = setup(), o = await s.owner()
    expect((await goal(s, o, 9000)).status).toBe(200); expect((await db(s)).barbers[0].goal).toBe(9000)
    await s.call('PUT', 'owner/barbers/b1', { specialty: 'Fades' }, o); expect((await db(s)).barbers[0].goal).toBe(9000)
    await goal(s, o, 0); expect((await db(s)).barbers[0].goal).toBeUndefined()
    await goal(s, o, -5); expect((await db(s)).barbers[0].goal).toBeUndefined()
  })
  test('counts finished visits of this month, without tips', async () => {
    const s = setup(); await s.owner(); const d = await db(s); d.barbers[0].goal = 1000
    d.bookings = [visit('2026-01-02', 200), visit(TODAY, 100), visit('2025-12-31', 900), visit(TODAY, 70, { barberId: 'b2' }), visit(TODAY, 50, { status: 'booked', payment: null })]
    expect(goalOf(d, d.barbers[0], TODAY)).toMatchObject({ barberId: 'b1', goal: 1000, made: 300, left: 700 })
  })
  test('shares what is left over the days still to work, today included', async () => {
    const s = setup(); await s.owner(); const d = await db(s); d.barbers[0].goal = 2600; d.barbers[0].hours = null
    d.settings.hours = d.settings.hours.map((h, k) => ({ ...h, closed: k === 5 })); d.barbers[0].dates = [{ date: '2026-01-07', open: 0, close: 0, closed: true }]
    // 6 to 31 January is 26 days: less four Fridays and one day off.
    expect(goalOf(d, d.barbers[0], TODAY)).toMatchObject({ days: 21, perDay: 124 })
  })
  test('is reached, and asks nothing more', async () => {
    const s = setup(); await s.owner(); const d = await db(s); d.barbers[0].goal = 250; d.bookings = [visit(TODAY, 300)]
    expect(goalOf(d, d.barbers[0], TODAY)).toMatchObject({ made: 300, left: 0, perDay: 0 })
    delete d.barbers[0].goal; expect(goalOf(d, d.barbers[0], TODAY)).toBeNull()
  })
  test('a barber sees their own and nobody else does', async () => {
    const s = setup(), o = await s.owner(), mine = await s.barber(o, 'b1'); await goal(s, o, 9000); await goal(s, o, 7000, 'b2')
    const state = (token: string) => s.call('GET', 'staff/state', undefined, token).then(r => r.body)
    expect((await state(o)).goals.map((g: any) => g.goal)).toEqual([9000, 7000])
    const b = await state(mine); expect(b.goals.map((g: any) => g.goal)).toEqual([9000]); expect(b.barbers.find((x: any) => x.id === 'b2').goal).toBeUndefined()
    expect(JSON.stringify((await s.call('GET', 'config')).body)).not.toContain('9000')
  })
  test('a barber cannot set it', async () => {
    const s = setup(), o = await s.owner(), mine = await s.barber(o, 'b1')
    await s.call('PUT', 'staff/me', { goal: 5 }, mine); expect((await db(s)).barbers[0].goal).toBeUndefined()
    expect((await goal(s, mine, 5)).status).toBeGreaterThanOrEqual(400)
  })
})
