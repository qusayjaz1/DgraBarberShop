import { describe, expect, test, vi } from 'vitest'
import type { Booking, Database } from '../shared/types.ts'
import { normalizePhone } from '../shared/time.ts'
import { NOW, setup, TODAY, TOMORROW } from './helpers.ts'

type S = ReturnType<typeof setup>
const db = async (s: S) => (await s.store.get<Database>('db'))!.value
const act = (s: S, token: string, id: string, body: object) => s.call('POST', 'staff/bookings/' + id, body, token)
const add = (s: S, token: string, over: object = {}) => s.call('POST', 'staff/bookings', { name: 'Sami', phone: '0591234567', serviceIds: ['svc1'], barberId: 'b1', date: TODAY, start: 600, lang: 'en', note: '', ...over }, token)
const later = (hours: number) => new Date(NOW.getTime() + hours * 3600e3)

describe('signing in under attack', () => {
  test('one device guessing PINs does not lock the owner out elsewhere', async () => {
    const s = setup(); await s.owner()
    for (let i = 0; i < 70; i++) await s.call('POST', 'auth/login', { who: 'owner', pin: '000000' }, '', '6.6.6.6')
    expect((await s.call('POST', 'auth/login', { who: 'owner', pin: '482913' }, '', '2.2.2.2')).status).toBe(200)
  })
})

describe('no chair is ever booked twice', () => {
  test('undoing a no-show is refused once the time was given to someone else', async () => {
    const s = setup(), o = await s.owner(), b = (await add(s, o)).body.booking
    await act(s, o, b.id, { action: 'noshow' })
    expect((await add(s, o, { phone: '0597777777', name: 'Omar' })).status).toBe(201)
    expect(await act(s, o, b.id, { action: 'undo' })).toMatchObject({ status: 409, body: { error: 'taken' } })
  })
  test('moving keeps the booked length even after the service got shorter', async () => {
    const s = setup(), o = await s.owner(), mine = (await s.book({ serviceIds: ['svc4'] })).body.booking
    await s.call('PUT', 'owner/services/svc4', { duration: 30 }, o)
    await s.book({ phone: '0597777777', start: 750 })
    const free = (await s.call('GET', `slots?services=svc4&barber=b1&date=${TOMORROW}&length=60`)).body.map((x: any) => x.start)
    expect(free).not.toContain(720); expect(free).toContain(690)
    expect((await s.call('POST', 'my/move', { code: mine.code, phone: mine.phone, date: TOMORROW, start: 720 })).body.error).toBe('taken')
  })
  test('a booking for a service that was removed can still be moved', async () => {
    const s = setup(), o = await s.owner(), mine = (await s.book({ serviceIds: ['svc4'] })).body.booking
    await s.call('DELETE', 'owner/services/svc4', undefined, o)
    const r = await s.call('POST', 'my/move', { code: mine.code, phone: mine.phone, date: TOMORROW, start: 720 })
    expect(r.body.booking).toMatchObject({ start: 720, end: 780 })
  })
})

describe('messages', () => {
  test('a reminder names the day, in both languages', async () => {
    for (const lang of ['en', 'ar']) {
      const s = setup({ smsOn: true }), o = await s.owner()
      await s.call('PUT', 'owner/settings', { remindHours: 48 }, o); await s.book({ lang }); s.sent.length = 0
      await s.api.tick()
      expect(s.sent[0].text).toContain(lang === 'en' ? 'Wednesday 7 January' : '7 كانون الثاني'); expect(s.sent[0].text).not.toMatch(/today|اليوم/)
    }
  })
  test('a booking still succeeds when writing the message log fails', async () => {
    const s = setup(); await s.owner()
    const set = s.store.set.bind(s.store), quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    s.store.set = async (k, v, e) => k === 'db' && (v as Database).messages.length ? false : set(k, v, e)
    expect((await s.book()).status).toBe(201)
    quiet.mockRestore()
  })
  test('a failed reminder is tried again, but not forever', async () => {
    const s = setup({ smsOn: true }); await s.book({ date: TODAY, start: 600 }); s.sent.length = 0
    s.setNow(later(0.5)); s.line.down = true; await s.api.tick(); s.line.down = false; await s.api.tick(); await s.api.tick()
    expect(s.sent).toHaveLength(1)
    const t = setup({ smsOn: true }); await t.book({ date: TODAY, start: 600 }); t.setNow(later(0.5)); t.line.down = true
    for (let i = 0; i < 6; i++) await t.api.tick()
    expect((await db(t)).messages.filter(m => m.kind === 'reminder')).toHaveLength(3)
  })
  test('strangers cannot use the shop to text abroad, or to flood one number', async () => {
    const s = setup({ smsOn: true })
    await s.book({ phone: '+447700900123' }); expect(s.sent).toHaveLength(0)
    expect((await db(s)).messages[0].status).toBe('notSent')
    await s.book({ phone: '+970591112223', start: 660 }); expect(s.sent).toHaveLength(1)
    for (let i = 0; i < 12; i++) { const b = (await s.book({ phone: '0597777777', start: 720 })).body.booking; await s.call('POST', 'my/cancel', { code: b.code, phone: b.phone }) }
    expect(s.sent.filter(m => m.to === '+972597777777').length).toBeLessThanOrEqual(8)
  })
  test('a name cannot carry a link', async () => {
    const s = setup(); expect((await s.book({ name: 'Win now https://evil.example/x' })).body.booking.name).toBe('Win now https evil example x')
    expect((await s.book({ name: 'Dr. Abu-Ali O’Neil', phone: '0597777777', start: 660 })).body.booking.name).toBe('Dr. Abu-Ali O’Neil')
  })
})

describe('loyalty and privacy', () => {
  test('undoing a free cut gives back the stamps it cost, not today’s rule', async () => {
    const s = setup(), o = await s.owner(); await s.call('PUT', 'owner/settings', { loyaltyEvery: 2 }, o)
    for (const start of [540, 570]) await act(s, o, (await add(s, o, { start })).body.booking.id, { action: 'finish', payment: { method: 'cash' } })
    const b = (await add(s, o, { start: 600 })).body.booking; await act(s, o, b.id, { action: 'finish', payment: { free: true } })
    await s.call('PUT', 'owner/settings', { loyaltyEvery: 10 }, o); await act(s, o, b.id, { action: 'undo' })
    expect((await db(s)).customers[0].stamps).toBe(2)
  })
  test('deleting a customer removes them everywhere', async () => {
    const s = setup(), o = await s.owner(), old = (await add(s, o)).body.booking
    await act(s, o, old.id, { action: 'finish', payment: { method: 'cash' } })
    await s.call('POST', 'my/review', { code: old.code, phone: old.phone, rating: 5, text: 'Good' })
    const next = new Date('2026-06-02T07:00:00Z'); s.setNow(next); await s.api.tick()
    const o2 = (await s.call('POST', 'auth/login', { who: 'owner', pin: '482913' })).body.token
    expect((await s.store.get<Booking[]>('archive/2026-01'))!.value[0].name).toBe('Sami')
    await s.call('POST', 'waitlist', { name: 'Sami', phone: '0591234567', serviceIds: ['svc1'], date: '2026-06-03' })
    await s.call('POST', 'queue', { name: 'Sami', phone: '0591234567', serviceIds: ['svc1'] })
    expect((await s.call('DELETE', 'owner/customers/972591234567', undefined, o2)).status).toBe(200)
    const everything = JSON.stringify([await db(s), (await s.store.get('archive/2026-01'))!.value])
    expect(everything).not.toMatch(/Sami|591234567/)
  })
  test('a barber cannot open a client record just by typing the phone number', async () => {
    const s = setup(), o = await s.owner(), b1 = await s.barber(o), theirs = (await add(s, o, { barberId: 'b2' })).body.booking
    await act(s, o, theirs.id, { action: 'finish', payment: { amount: 60, method: 'cash' } })
    await s.call('PUT', 'staff/customers/972591234567', { note: 'private' }, o)
    const mine = (await add(s, b1, { start: 660 })).body.booking
    expect((await s.call('GET', 'staff/state', undefined, b1)).body.customers).toEqual([])
    expect((await s.call('PUT', 'staff/customers/972591234567', { note: 'x' }, b1)).status).toBe(404)
    await act(s, b1, mine.id, { action: 'start' })
    const seen = (await s.call('GET', 'staff/state', undefined, b1)).body.customers
    expect(seen).toHaveLength(1); expect(seen[0].spent).toBe(0)
  })
})

test('phone numbers as people type them', () => {
  for (const typed of ['٠٥٩١٢٣٤٥٦٧', '591234567', '+972 0591234567', '972 59 123 4567', '۰۵۹۱۲۳۴۵۶۷']) expect(normalizePhone(typed, '972'), typed).toBe('972591234567')
  expect(normalizePhone('+44 7700 900123', '972')).toBe('447700900123')
})
