import { describe, expect, test } from 'vitest'
import type { Database } from '../shared/types.ts'
import { addDays } from '../shared/time.ts'
import { onWall } from '../shared/cuts.ts'
import { setup, TODAY, TOMORROW } from './helpers.ts'

type S = ReturnType<typeof setup>
const db = async (s: S) => (await s.store.get<Database>('db'))!.value
const guest = (name = 'Adam') => ({ name, serviceIds: ['svc1'] })
const phone = '0591234567', noon = new Date(TODAY + 'T06:00:00Z')

describe('people who booked together', () => {
  const split = async (s: S) => {
    const b = (await s.book({ guests: [guest()] })).body, other = addDays(TOMORROW, 1)
    const r = await s.call('POST', 'my/move', { code: b.booking.code, phone, date: other, start: 660, barberId: 'b1' })
    expect(r.status).toBe(200); return { code: b.booking.code, other, view: r.body }
  }
  test('cancel for everyone reaches the ones on another day too', async () => {
    const s = setup({ smsOn: true }), { code, view, other } = await split(s)
    expect(view.party.map((p: any) => p.date).sort()).toEqual([TOMORROW, other])
    await s.call('POST', 'my/cancel', { code, phone, everyone: true })
    expect((await db(s)).bookings.map(b => b.status)).toEqual(['cancelled', 'cancelled'])
    expect(s.sent.filter(m => /cancelled/.test(m.text))).toHaveLength(2)
  })
  test('move for everyone brings them back together', async () => {
    const s = setup(), { code } = await split(s)
    expect((await s.call('POST', 'my/move', { code, phone, date: TOMORROW, start: 900, barberId: 'b1', everyone: true })).status).toBe(200)
    expect((await db(s)).bookings.map(b => [b.date, b.start]).sort()).toEqual([[TOMORROW, 900], [TOMORROW, 930]])
  })
  test('the view adds up the whole group', async () => {
    const s = setup(), { booking, party } = (await s.book({ guests: [guest()] })).body
    expect(party.map((p: any) => [p.start, p.end, p.price])).toEqual([[600, 630, booking.price], [630, 660, booking.price]])
  })
  test('the first person in the chair decides whether it is too late, whoever asks', async () => {
    const s = setup(); s.setNow(new Date(TODAY + 'T03:00:00Z'))
    const { party } = (await s.book({ date: TODAY, start: 600, guests: [guest()] })).body, hours = (await db(s)).settings.cancelHours
    const at = (minute: number) => s.setNow(new Date(Date.parse(TODAY + 'T00:00:00Z') + (minute - shift) * 60e3)), shift = await (async () => { s.setNow(noon); return (await s.call('GET', 'config')).body.now - 360 })()
    at(600 - hours * 60 + 10)
    expect((await s.call('POST', 'my/cancel', { code: party[1].code, phone, everyone: true })).body.error).toBe('tooLate')
    expect((await s.call('POST', 'my/cancel', { code: party[1].code, phone })).status).toBe(200)
  })
  test('a reminder that failed goes out again for a group', async () => {
    const s = setup({ smsOn: true }); await s.book({ guests: [guest()] }); s.sent.length = 0
    const b = (await db(s)).bookings[0], soon = new Date(Date.parse(b.date + 'T00:00:00Z') + 6.5 * 3600e3)
    s.setNow(soon); s.line.down = true; await s.api.tick('https://x.test'); s.line.down = false; await s.api.tick('https://x.test'); await s.api.tick('https://x.test')
    expect(s.sent).toHaveLength(1)
  })
  test('a waiting group hears only about a gap that fits all of them', async () => {
    const s = setup({ smsOn: true }), o = await s.owner(), day = (await db(s)).settings.hours[new Date(TOMORROW).getUTCDay()]
    const block = (start: number, end: number) => s.call('POST', 'staff/blocks', { barberId: 'b1', date: TOMORROW, start, end, reason: '' }, o)
    await block(day.open, 600); await block(660, day.close); const one = (await s.book()).body.booking, two = (await s.book({ start: 630, phone: '0597654321', name: 'Rami' })).body.booking
    expect((await s.call('POST', 'waitlist', { name: 'Fadi', phone: '0599999999', serviceIds: ['svc1'], length: 60, barberId: 'b1', date: TOMORROW, lang: 'en' })).status).toBe(201)
    await s.call('POST', 'my/cancel', { code: one.code, phone }); expect((await db(s)).waitlist[0].status).toBe('waiting')
    await s.call('POST', 'my/cancel', { code: two.code, phone: '0597654321' }); expect((await db(s)).waitlist[0].status).toBe('notified')
  })
})

test('ending a standing appointment says the later ones are gone too', async () => {
  const s = setup({ smsOn: true }), o = await s.owner()
  const { booking } = (await s.call('POST', 'staff/bookings', { name: 'Sami', phone, serviceIds: ['svc1'], barberId: 'b1', date: TOMORROW, start: 600, repeat: { weeks: 1, times: 3 } }, o)).body
  s.sent.length = 0; await s.call('POST', 'staff/bookings/' + booking.id, { action: 'cancel', later: true }, o)
  expect(s.sent).toHaveLength(1); expect(s.sent[0].text).toMatch(/later/)
})

test('a gift card spent elsewhere in the meantime stops the checkout', async () => {
  const s = setup(), o = await s.owner(), { card } = (await s.call('POST', 'staff/gifts', { amount: 60, method: 'cash' }, o)).body
  const visit = async (start: number) => (await s.call('POST', 'staff/bookings', { name: 'Sami', serviceIds: ['svc1'], barberId: 'b1', date: TODAY, start }, o)).body.booking.id
  const pay = (id: string, amount: number, giftAmount: number) => s.call('POST', 'staff/bookings/' + id, { action: 'finish', payment: { amount, method: 'cash', giftCode: card.code, giftAmount } }, o)
  const a = await visit(600), b = await visit(660)
  expect((await pay(b, 40, 40)).status).toBe(200); expect((await pay(a, 60, 60)).body.error).toBe('giftChanged'); expect((await pay(a, 60, 20)).status).toBe(200)
})

test('taken today is the money that came in: tips and sales, not what a gift card covered', async () => {
  const s = setup(), o = await s.owner(), taken = async (who: string) => (await s.call('GET', 'staff/state', undefined, who)).body.taken
  const { card } = (await s.call('POST', 'staff/gifts', { amount: 50, method: 'cash' }, o)).body
  const { id } = (await s.call('POST', 'staff/bookings', { name: 'Sami', serviceIds: ['svc1'], barberId: 'b1', date: TODAY, start: 600 }, o)).body.booking
  await s.call('POST', 'staff/bookings/' + id, { action: 'finish', payment: { amount: 60, tip: 5, method: 'cash', giftCode: card.code } }, o)
  expect(await taken(o)).toBe(50 + 10 + 5); expect(await taken(await s.barber(o))).toBe(10 + 5)
})

test('staff and customers count the wall the same way', async () => {
  const s = setup(), o = await s.owner(), all = (await db(s)).styles
  await s.call('PUT', 'owner/styles/' + all[0].id, { active: false }, o)
  const seen = (await s.call('GET', 'config')).body.styles, st = (await s.call('GET', 'staff/state', undefined, o)).body
  expect(onWall(st.styles, st.services).map(x => x.id)).toEqual(seen.map((x: any) => x.id)); expect(seen[0].id).toBe(all[1].id)
})

test('a shop that takes its own name does not keep ours in Arabic and Hebrew', async () => {
  const s = setup(), o = await s.owner(), settings = (await db(s)).settings
  await s.call('PUT', 'owner/settings', { ...settings, shopName: 'Sharp Side' }, o)
  expect((await db(s)).settings).toMatchObject({ shopName: 'Sharp Side', shopNameAr: '', shopNameHe: '' })
  await s.call('PUT', 'owner/settings', { ...settings, shopName: 'Sharp Side', shopNameAr: 'شارب سايد' }, o)
  expect((await db(s)).settings).toMatchObject({ shopNameAr: 'شارب سايد', shopNameHe: '' })
})
