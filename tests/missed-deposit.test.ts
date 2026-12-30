import { describe, expect, test } from 'vitest'
import { loadDatabase } from '../server/db.ts'
import { setup, TODAY } from './helpers.ts'

type S = ReturnType<typeof setup>
const SAMI = '0591234567'
const shop = async (settings: object = { depositMissed: 1 }) => { const s = setup(), o = await s.owner(); expect((await s.call('PUT', 'owner/settings', { depositAsk: 20, depositHow: 'Bit', ...settings }, o)).status).toBe(200); return { s, o } }
const db = async (s: S) => (await loadDatabase(s.store)).db
let n = 0
const visit = async (s: S, o: string, action: string) => {
  const start = 540 + n++ % 10 * 45, id = (await s.call('POST', 'staff/bookings', { name: 'Sami', phone: SAMI, serviceIds: ['svc1'], barberId: 'b1', date: TODAY, start }, o)).body.booking.id as string
  await s.call('POST', 'staff/bookings/' + id, action === 'finish' ? { action, payment: { amount: 60, method: 'cash' } } : { action }, o); return id
}
const client = async (s: S) => (await db(s)).customers.find(c => c.id.endsWith('591234567'))!

describe('a deposit after missed visits', () => {
  test('asks nobody who always came', async () => {
    const { s, o } = await shop(); expect((await s.book()).body.deposit).toBeNull()
    await visit(s, o, 'finish'); expect((await s.book({ start: 720 })).body.deposit).toBeNull()
  })
  test('asks after as many as the owner said', async () => {
    const { s, o } = await shop({ depositMissed: 2 })
    await visit(s, o, 'noshow'); expect((await s.book()).body.deposit).toBeNull()
    await visit(s, o, 'noshow'); expect((await s.book({ start: 720 })).body.deposit).toEqual({ amount: 20, state: 'due' })
  })
  test('nought means everyone, as before', async () => {
    const { s } = await shop({}); expect((await s.book()).body.deposit).toEqual({ amount: 20, state: 'due' })
    const old = await db(s); expect(old.settings.depositMissed ?? 0).toBe(0)
  })
  test('a visit marked by mistake does not count', async () => {
    const { s, o } = await shop(), id = await visit(s, o, 'noshow')
    await s.call('POST', 'staff/bookings/' + id, { action: 'undo' }, o)
    expect((await s.book({ start: 720 })).body.deposit).toBeNull()
  })
  test('the owner can start a client from nought again', async () => {
    const { s, o } = await shop(); await visit(s, o, 'finish'); await visit(s, o, 'noshow'); const c = await client(s)
    const b = await s.barber(o); expect((await s.call('PUT', 'staff/customers/' + c.id, { forgive: true }, b)).status).toBe(200)
    expect((await client(s)).forgiven).toBeUndefined() // a barber cannot
    await s.call('PUT', 'staff/customers/' + c.id, { forgive: true }, o)
    expect(await client(s)).toMatchObject({ noShows: 1, forgiven: 1 }) // what happened stays written down
    expect((await s.book({ start: 720 })).body.deposit).toBeNull()
    await visit(s, o, 'noshow'); expect((await s.book({ start: 780 })).body.deposit).toEqual({ amount: 20, state: 'due' })
  })
  test('taking back a missed visit after that never goes below nought', async () => {
    const { s, o } = await shop(), id = await visit(s, o, 'noshow'), c = await client(s)
    await s.call('PUT', 'staff/customers/' + c.id, { forgive: true }, o); await s.call('POST', 'staff/bookings/' + id, { action: 'undo' }, o)
    await visit(s, o, 'noshow'); expect((await s.book({ start: 1005 })).body.deposit).toEqual({ amount: 20, state: 'due' })
  })
  test('is a small whole number', async () => {
    const { s, o } = await shop({ depositMissed: 99 }); expect((await db(s)).settings.depositMissed).toBe(5)
    await s.call('PUT', 'owner/settings', { depositMissed: -1 }, o); expect((await db(s)).settings.depositMissed).toBe(0)
  })
  test('everyone can read the rule, and nobody whom it meets', async () => {
    const { s, o } = await shop(); await visit(s, o, 'noshow')
    const c = (await s.call('GET', 'config')).body; expect(c.settings.depositMissed).toBe(1); expect(JSON.stringify(c)).not.toContain('Sami')
  })
})
