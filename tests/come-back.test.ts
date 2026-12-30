import { describe, expect, test } from 'vitest'
import { loadDatabase, transact } from '../server/db.ts'
import { addDays } from '../shared/time.ts'
import { phone, setup, TODAY, TOMORROW } from './helpers.ts'

const at = (time: string, date = TODAY) => new Date(`${date}T${time}:00+02:00`), PHONE = '0591234567'
type S = ReturnType<typeof setup>
const on = (s: S, code: string, name = 'sami', number = PHONE) => s.call('POST', 'push', { sub: phone(name), tickets: [{ code, phone: number }] })
const idOf = async (s: S, code: string) => (await loadDatabase(s.store)).db.bookings.find(b => b.code === code)!.id

describe('time for the next cut', () => {
  const visited = async (s: S) => { const o = await s.owner(), b = (await s.book()).body.booking; await on(s, b.code); s.setNow(at('10:00', TOMORROW)); await s.call('POST', 'staff/bookings/' + await idOf(s, b.code), { action: 'finish', payment: { amount: 60 } }, o); s.rang.length = 0; return { o, b } }
  const DAY = addDays(TOMORROW, 28)
  test('is said once, some weeks after a visit, in the afternoon', async () => {
    const s = setup(), { b } = await visited(s)
    s.setNow(at('17:00', addDays(DAY, -1))); await s.api.tick(); expect(s.rang).toEqual([])
    s.setNow(at('10:00', DAY)); await s.api.tick(); expect(s.rang).toEqual([])
    s.setNow(at('17:00', DAY)); await s.api.tick(); await s.api.tick(); s.setNow(at('17:00', addDays(DAY, 1))); await s.api.tick()
    expect(s.rang).toHaveLength(1); expect(s.rang[0]).toMatchObject({ to: 'sami', url: '/book?again=' + b.code }); expect(s.rang[0].body).toMatch(/next cut/)
  })
  test('is not said to someone who already has a new booking, or came again since', async () => {
    const s = setup(), { o } = await visited(s)
    s.setNow(at('09:00', addDays(DAY, -3))); const again = (await s.book({ date: addDays(DAY, 5) })).body.booking; expect(again).toBeTruthy()
    s.setNow(at('17:00', DAY)); await s.api.tick(); expect(s.rang).toEqual([])
    await s.call('POST', 'staff/bookings/' + await idOf(s, again.code), { action: 'cancel' }, o); s.rang.length = 0
    s.setNow(at('17:00', addDays(DAY, 1))); await s.api.tick(); expect(s.rang).toHaveLength(1)
  })
  test('is up to the shop: other weeks, or never', async () => {
    const s = setup(), { o } = await visited(s)
    expect((await s.call('GET', 'config')).body.settings.againWeeks).toBe(4)
    await s.call('PUT', 'owner/settings', { againWeeks: 0 }, o); s.setNow(at('17:00', DAY)); await s.api.tick(); expect(s.rang).toEqual([])
    await s.call('PUT', 'owner/settings', { againWeeks: 4 }, o); await s.api.tick(); expect(s.rang).toHaveLength(1)
  })
  test('is not said to someone who was cut long before it was switched on, or who the shop has blocked', async () => {
    const s = setup(); await visited(s); s.setNow(at('17:00', addDays(DAY, 20))); await s.api.tick(); expect(s.rang).toEqual([])
    await transact(s.store, db => { db.customers[0].blocked = true }); s.setNow(at('17:00', DAY)); await s.api.tick(); expect(s.rang).toEqual([])
  })
  test('is one message for people who came together', async () => {
    const s = setup(), o = await s.owner(), b = (await s.book({ guests: [{ name: 'Adam', serviceIds: ['svc1'] }] })).body.booking; await on(s, b.code)
    s.setNow(at('10:00', TOMORROW)); for (const x of (await loadDatabase(s.store)).db.bookings) await s.call('POST', 'staff/bookings/' + x.id, { action: 'finish', payment: { amount: 60 } }, o)
    s.setNow(at('17:00', DAY)); await s.api.tick(); expect(s.rang).toHaveLength(1)
  })
})

describe('an earlier chair', () => {
  const LATER = addDays(TODAY, 8)
  /** Someone holds tomorrow at 10:00. Adam is booked next week with the same barber and would come sooner. */
  const both = async (s: S) => {
    const first = (await s.book()).body.booking, adam = (await s.book({ name: 'Adam', phone: '0597777777', date: LATER, start: 720 })).body.booking
    await on(s, adam.code, 'adam', '0597777777')
    const want = await s.call('POST', 'my/sooner', { code: adam.code, phone: '0597777777', on: true })
    return { first, adam, want }
  }
  const mine = (s: S, code: string) => s.call('POST', 'my/find', { code, phone: '0597777777' })
  const drop = (s: S, code: string) => s.call('POST', 'my/cancel', { code, phone: PHONE })

  test('is offered to people booked later who asked, and one tap takes it', async () => {
    const s = setup(), { first, adam, want } = await both(s); expect(want.body.sooner).toBe(true); expect(want.body.earlier).toBeNull()
    await drop(s, first.code)
    expect(s.rang).toHaveLength(1); expect(s.rang[0]).toMatchObject({ to: 'adam', url: '/my?code=' + adam.code }); expect(s.rang[0].body).toContain('10:00')
    const seen = (await mine(s, adam.code)).body; expect(seen.earlier).toEqual({ date: TOMORROW, start: 600 })
    const took = await s.call('POST', 'my/move', { code: adam.code, phone: '0597777777', ...seen.earlier }); expect(took.body.booking).toMatchObject({ date: TOMORROW, start: 600 }); expect(took.body.earlier).toBeNull()
  })
  test('is not offered to anyone who did not ask, or changed their mind', async () => {
    const s = setup(), { first, adam } = await both(s); expect((await s.call('POST', 'my/sooner', { code: adam.code, phone: '0597777777', on: false })).body.sooner).toBe(false)
    await drop(s, first.code); expect(s.rang).toEqual([])
  })
  test('disappears when somebody else was faster', async () => {
    const s = setup(), { first, adam } = await both(s); await drop(s, first.code); await s.book({ name: 'Fast', phone: '0595555555' })
    expect((await mine(s, adam.code)).body.earlier).toBeNull()
  })
  test('goes first to a person on the waitlist who can be told', async () => {
    const s = setup(), { first } = await both(s)
    const w = (await s.call('POST', 'waitlist', { name: 'Wait', phone: '0598888888', serviceIds: ['svc1'], barberId: 'b1', date: TOMORROW })).body; await s.call('POST', 'push', { sub: phone('wait'), wait: w.id })
    await drop(s, first.code); expect(s.rang.map(r => r.to)).toEqual(['wait'])
  })
  test('is only about the time that came free, with the same barber, before their own', async () => {
    const s = setup(), o = await s.owner(); await both(s)
    const other = (await s.book({ barberId: 'b2', name: 'B', phone: '0594444444' })).body.booking, last = (await s.book({ date: addDays(LATER, 1), name: 'C', phone: '0593333333' })).body.booking
    await s.call('POST', 'my/cancel', { code: other.code, phone: '0594444444' }); await s.call('POST', 'my/cancel', { code: last.code, phone: '0593333333' }); expect(s.rang).toEqual([])
    await s.call('POST', 'staff/bookings/' + (await loadDatabase(s.store)).db.bookings[0].id, { action: 'move', date: LATER, start: 900, barberId: 'b1' }, o); expect(s.rang.map(r => r.to)).toEqual(['adam'])
  })
  test('is not for a booking of several people or a wedding', async () => {
    const s = setup(), b = (await s.book({ guests: [{ name: 'Adam', serviceIds: ['svc1'] }] })).body
    expect(b.sooner).toBeNull(); expect((await s.call('POST', 'my/sooner', { code: b.booking.code, phone: PHONE, on: true })).status).toBe(409)
  })
  test('tells three people at most', async () => {
    const s = setup(), first = (await s.book()).body.booking
    for (let i = 0; i < 5; i++) { const n = '059666666' + i, b = (await s.book({ name: 'P' + i, phone: n, date: addDays(LATER, i) })).body.booking; await on(s, b.code, 'p' + i, n); await s.call('POST', 'my/sooner', { code: b.code, phone: n, on: true }) }
    await drop(s, first.code); expect(s.rang.map(r => r.to).sort()).toEqual(['p0', 'p1', 'p2'])
  })
})

describe('a deposit', () => {
  const asks = async (over = {}) => { const s = setup(), o = await s.owner(); await s.call('PUT', 'owner/settings', { depositAsk: 20, depositHow: 'Bit to the shop', depositLink: 'https://pay.example/shop', ...over }, o); return { s, o } }
  test('is asked for only when the shop wants one', async () => {
    const s = setup(); expect((await s.book()).body.deposit).toBeNull()
    const { s: x } = await asks(); expect((await x.call('GET', 'config')).body.settings).toMatchObject({ depositAsk: 20, depositHow: 'Bit to the shop', depositLink: 'https://pay.example/shop' })
    expect((await x.book()).body.deposit).toEqual({ amount: 20, state: 'due' })
  })
  test('is never more than the visit costs, and never on a booking the shop makes', async () => {
    const { s, o } = await asks({ depositAsk: 500 }); expect((await s.book()).body.deposit.amount).toBe(60)
    const made = await s.call('POST', 'staff/bookings', { name: 'Walk', phone: '0592222222', serviceIds: ['svc1'], barberId: 'b1', date: TOMORROW, start: 720 }, o); expect(made.status).toBe(201)
    expect((await loadDatabase(s.store)).db.bookings.find(b => b.name === 'Walk')!.due).toBeUndefined()
  })
  test('counts as money only when the staff say it arrived', async () => {
    const { s, o } = await asks(), b = (await s.book()).body.booking; await on(s, b.code); await s.call('POST', 'staff/push', { sub: phone('owner') }, o)
    const said = await s.call('POST', 'my/paid', { code: b.code, phone: PHONE }); expect(said.body.deposit).toEqual({ amount: 20, state: 'said' }); await s.call('POST', 'my/paid', { code: b.code, phone: PHONE })
    expect(s.rang.map(r => r.to)).toEqual(['owner']); expect(s.rang[0].title).toMatch(/deposit/i)
    const id = await idOf(s, b.code); expect((await loadDatabase(s.store)).db.bookings[0].deposit).toBeUndefined()
    s.rang.length = 0; await s.call('POST', 'staff/bookings/' + id, { action: 'deposit', amount: 20, method: 'transfer' }, o)
    expect((await s.call('POST', 'my/find', { code: b.code, phone: PHONE })).body.deposit).toEqual({ amount: 20, state: 'paid' })
    expect(s.rang.map(r => r.to)).toEqual(['sami']); expect((await s.call('POST', 'my/paid', { code: b.code, phone: PHONE })).status).toBe(409)
  })
  test('can be let go by the staff', async () => {
    const { s, o } = await asks(), b = (await s.book()).body.booking, id = await idOf(s, b.code)
    expect((await s.call('POST', 'staff/bookings/' + id, { action: 'waive' }, o)).status).toBe(200)
    expect((await s.call('POST', 'my/find', { code: b.code, phone: PHONE })).body.deposit).toBeNull()
  })
  test('needs a way to pay before it can be switched on, and a safe link', async () => {
    const s = setup(), o = await s.owner()
    expect((await s.call('PUT', 'owner/settings', { depositAsk: 20 }, o)).body.error).toBe('depositHow')
    await s.call('PUT', 'owner/settings', { depositAsk: 20, depositHow: 'Bit', depositLink: 'javascript:alert(1)' }, o)
    expect((await s.call('GET', 'config')).body.settings.depositLink).toBe('')
  })
})

test('a shop from before opens with the new settings', async () => {
  const s = setup(); await s.owner(); const found = (await s.store.get<any>('db'))!, old = structuredClone(found.value); old.version = 5; for (const k of ['againWeeks', 'depositAsk', 'depositLink', 'depositHow', 'depositHowAr', 'depositHowHe']) delete old.settings[k]
  await s.store.set('db', old, found.etag); const { db } = await loadDatabase(s.store); expect(db.settings).toMatchObject({ againWeeks: 4, depositAsk: 0, depositHow: '' })
})
