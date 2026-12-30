import { describe, expect, test } from 'vitest'
import { loadDatabase, transact } from '../server/db.ts'
import { addDays } from '../shared/time.ts'
import { phone, setup, TODAY, TOMORROW } from './helpers.ts'

const at = (time: string, date = TODAY) => new Date(`${date}T${time}:00+02:00`), PHONE = '0591234567'
type S = ReturnType<typeof setup>
const on = (s: S, code: string, name = 'sami', number = PHONE) => s.call('POST', 'push', { sub: phone(name), tickets: [{ code, phone: number }] })
const idOf = async (s: S, code: string) => (await loadDatabase(s.store)).db.bookings.find(b => b.code === code)!.id
const finish = async (s: S, o: string, code: string) => s.call('POST', 'staff/bookings/' + await idOf(s, code), { action: 'finish', payment: { amount: 60 } }, o)
const PIC = 'data:image/jpeg;base64,/9j/' + 'A'.repeat(200), PIC2 = 'data:image/jpeg;base64,/9j/' + 'B'.repeat(200)
const pics = async (s: S) => (await s.store.list('pic/')).length
const mine = (s: S, path: string, code: string, more = {}, number = PHONE) => s.call('POST', 'my/' + path, { code, phone: number, ...more })

describe('where bookings come from', () => {
  test('is kept with the booking and counted by the day of the visit', async () => {
    const s = setup(), o = await s.owner()
    await s.book({ via: 'google' }); await s.book({ via: 'instagram', start: 660, phone: '0597777777' }); await s.book({ via: 'google', start: 720, phone: '0598888888' }); await s.book({ via: '<b>', start: 780, phone: '0596666666' })
    const r = (await s.call('GET', `staff/report?from=${TOMORROW}&to=${TOMORROW}`, undefined, o)).body
    expect(r.byVia).toEqual({ google: 2, instagram: 1, poster: 0, friend: 0, card: 0, back: 0, other: 1 })
  })
  test('leaves out what was cancelled and what the staff typed in, and customers are not shown it', async () => {
    const s = setup(), o = await s.owner(), b = (await s.book({ via: 'poster' })).body
    expect(JSON.stringify(b)).not.toContain('poster')
    await mine(s, 'cancel', b.booking.code)
    await s.call('POST', 'staff/bookings', { name: 'Typed', phone: '', serviceIds: ['svc1'], barberId: 'b1', date: TOMORROW, start: 600 }, o)
    expect((await s.call('GET', `staff/report?from=${TOMORROW}&to=${TOMORROW}`, undefined, o)).body.byVia).toEqual({ google: 0, instagram: 0, poster: 0, friend: 0, card: 0, back: 0, other: 0 })
  })
})

describe('a picture for the barber', () => {
  test('is seen by the customer and the staff of that chair, and by nobody else', async () => {
    const s = setup(), o = await s.owner(), b1 = await s.barber(o), b2 = await s.barber(o, 'b2', '771205'), b = (await s.book()).body.booking
    const r = await mine(s, 'picture', b.code, { data: PIC }); expect(r.body.picture).toBe(true)
    const id = await idOf(s, b.code), seen = (t: string) => s.call('GET', 'staff/pictures/' + id, undefined, t)
    expect((await mine(s, 'pictures', b.code)).body.wanted).toBe(PIC)
    expect((await seen(b1)).body.wanted).toBe(PIC); expect((await seen(o)).body.wanted).toBe(PIC)
    expect((await seen(b2)).status).toBe(404); expect((await seen('')).status).toBe(401)
    expect((await mine(s, 'pictures', b.code, {}, '0597777777')).status).toBe(404)
    const key = (await s.store.list('pic/'))[0].slice(4); expect((await s.call('GET', 'img/' + key)).status).toBe(404)
  })
  test('can be changed or taken out, and the old one is gone from the store', async () => {
    const s = setup(), b = (await s.book()).body.booking
    await mine(s, 'picture', b.code, { data: PIC }); await mine(s, 'picture', b.code, { data: PIC2 }); expect(await pics(s)).toBe(1); expect((await mine(s, 'pictures', b.code)).body.wanted).toBe(PIC2)
    expect((await mine(s, 'picture', b.code, { data: '' })).body.picture).toBe(false); expect(await pics(s)).toBe(0)
  })
  test('must be a picture of a sensible size, on a booking that is still ahead', async () => {
    const s = setup(), o = await s.owner(), b = (await s.book()).body.booking
    for (const data of ['data:text/html;base64,PGI+', 'data:image/jpeg;base64,PGI+', 'data:image/jpeg;base64,/9j/' + 'A'.repeat(500_000)]) expect((await mine(s, 'picture', b.code, { data })).status).toBe(400)
    expect(await pics(s)).toBe(0)
    await finish(s, o, b.code); expect((await mine(s, 'picture', b.code, { data: PIC })).status).toBe(409); expect(await pics(s)).toBe(0)
  })
  test('that nothing points at any more is gone the next night', async () => {
    const s = setup(), b = (await s.book()).body.booking; await mine(s, 'picture', b.code, { data: PIC }); await s.store.set('pic/lost', { type: 'image/jpeg', data: '/9j/' }, null)
    s.setNow(at('03:02', TOMORROW)); await s.api.tick(); expect(await s.store.list('pic/')).toHaveLength(1); expect((await mine(s, 'pictures', b.code)).body.wanted).toBe(PIC)
  })
  test('goes away a week after the visit, or at once with a cancelled booking', async () => {
    const s = setup(), o = await s.owner(), a = (await s.book()).body.booking, b = (await s.book({ start: 660 })).body.booking
    await mine(s, 'picture', a.code, { data: PIC }); await mine(s, 'picture', b.code, { data: PIC }); await mine(s, 'cancel', b.code); await s.api.tick(); expect(await pics(s)).toBe(1)
    await finish(s, o, a.code); s.setNow(at('12:00', addDays(TOMORROW, 7))); await s.api.tick(); expect(await pics(s)).toBe(1)
    s.setNow(at('12:00', addDays(TOMORROW, 8))); await s.api.tick(); expect(await pics(s)).toBe(0)
    expect((await loadDatabase(s.store)).db.bookings.some(x => x.picture)).toBe(false)
  })
})

describe('my cuts', () => {
  const cut = async (s: S) => { const o = await s.owner(), t = await s.barber(o), b = (await s.book({ styleId: 'cut-quiff' })).body.booking; await finish(s, o, b.code); const id = await idOf(s, b.code); return { o, t, b, id, save: (data = PIC, as = t) => s.call('POST', `staff/bookings/${id}/cut`, { data }, as) } }
  test('the barber saves the finished cut, and the customer finds it on any later booking', async () => {
    const s = setup(), { t, save } = await cut(s); expect((await save()).status).toBe(201)
    const next = (await s.book({ date: addDays(TOMORROW, 1) })).body; expect(next.cuts).toBe(1)
    const r = (await mine(s, 'pictures', next.booking.code)).body
    expect(r.cuts).toEqual([{ id: expect.any(String), date: TOMORROW, barberId: 'b1', name: 'Sami', styleId: 'cut-quiff', fade: '', serviceIds: ['svc1'], image: PIC }])
    expect((await s.call('GET', 'staff/pictures/' + await idOf(s, next.booking.code), undefined, t)).body.cuts).toHaveLength(1)
  })
  test('only after the cut has started, and only for the chair it was in', async () => {
    const s = setup(), o = await s.owner(), t = await s.barber(o), other = await s.barber(o, 'b2', '771205'), id = await idOf(s, (await s.book()).body.booking.code), save = (as: string) => s.call('POST', `staff/bookings/${id}/cut`, { data: PIC }, as)
    expect((await save(t)).status).toBe(409); await s.call('POST', 'staff/bookings/' + id, { action: 'start' }, o)
    expect((await save(other)).status).toBe(404); expect((await save(t)).status).toBe(201); expect(await pics(s)).toBe(1)
  })
  test('one for each visit, eight at most, and the rest are gone from the store', async () => {
    const s = setup(), { save, t, id } = await cut(s); await save(); await save(PIC2)
    expect((await s.call('GET', 'staff/pictures/' + id, undefined, t)).body.cuts.map((x: any) => x.image)).toEqual([PIC2]); expect(await pics(s)).toBe(1)
    await transact(s.store, db => { db.customers[0].cuts = Array.from({ length: 8 }, (_, k) => ({ id: 'old' + k, bookingId: 'x' + k, date: '2025-01-01', barberId: 'b1', name: 'Sami', styleId: '', fade: '', serviceIds: [] })) })
    await save(); expect((await loadDatabase(s.store)).db.customers[0].cuts!.map(x => x.id).slice(1)).toEqual(['old0', 'old1', 'old2', 'old3', 'old4', 'old5', 'old6'])
  })
  test('the customer or the barber can take one out, and forgetting the client takes them all', async () => {
    const s = setup(), { b, o, t, save } = await cut(s), who = (await loadDatabase(s.store)).db.customers[0].id, first = async () => (await loadDatabase(s.store)).db.customers[0].cuts?.[0]?.id
    await save(); expect((await mine(s, 'cut/off', b.code, { id: await first() })).body.cuts).toBe(0); expect(await pics(s)).toBe(0)
    await save(); expect((await s.call('DELETE', `staff/cuts/${who}/${await first()}`, undefined, await s.barber(o, 'b2', '771205'))).status).toBe(404); expect((await s.call('DELETE', `staff/cuts/${who}/${await first()}`, undefined, t)).status).toBe(200); expect(await pics(s)).toBe(0)
    await save(); expect((await s.call('DELETE', 'owner/customers/' + (await loadDatabase(s.store)).db.customers[0].id, undefined, o)).status).toBe(200); expect(await pics(s)).toBe(0)
  })
  test('the lists the desk loads carry no pictures', async () => {
    const s = setup(), { o, save } = await cut(s); await save()
    expect(JSON.stringify((await s.call('GET', 'staff/state', undefined, o)).body)).not.toContain('base64')
  })
})

describe('asking for a Google review', () => {
  const LINK = 'https://g.page/r/abc/review'
  const done = async (s: S, link = LINK) => { const o = await s.owner(), b = (await s.book()).body.booking; await on(s, b.code); await s.call('PUT', 'owner/settings', { googleReview: link }, o); await finish(s, o, b.code); s.rang.length = 0; return { o, b } }
  test('goes to everybody with a finished visit, a while after it, once', async () => {
    const s = setup(), { b } = await done(s)
    s.setNow(at('11:00', TOMORROW)); await s.api.tick(); expect(s.rang).toEqual([])
    s.setNow(at('13:00', TOMORROW)); await s.api.tick(); await s.api.tick(); expect(s.rang).toHaveLength(1); expect(s.rang[0]).toMatchObject({ url: '/my?code=' + b.code }); expect(s.rang[0].body).toContain('Google')
  })
  test('does not wait for, or depend on, the stars given here', async () => {
    const s = setup(), { b } = await done(s); await mine(s, 'review', b.code, { rating: 1, text: 'No' })
    s.setNow(at('13:00', TOMORROW)); await s.api.tick(); expect(s.rang).toHaveLength(1)
  })
  test('is not sent at night, but the next morning, and never without a link', async () => {
    const s = setup(); await done(s); s.setNow(at('22:00', TOMORROW)); await s.api.tick(); expect(s.rang).toEqual([])
    s.setNow(at('10:00', addDays(TOMORROW, 1))); await s.api.tick(); expect(s.rang).toHaveLength(1)
    const z = setup(); await done(z, ''); z.setNow(at('13:00', TOMORROW)); await z.api.tick(); expect(z.rang).toEqual([])
  })
  test('is not asked of the same person again for three months', async () => {
    const s = setup(), { o } = await done(s); s.setNow(at('13:00', TOMORROW)); await s.api.tick(); s.rang.length = 0
    const day = addDays(TOMORROW, 14), b = (await s.book({ date: day })).body.booking; await on(s, b.code); s.setNow(at('10:00', day)); await finish(s, o, b.code); s.rang.length = 0
    s.setNow(at('13:00', day)); await s.api.tick(); expect(s.rang).toEqual([])
  })
  test('takes only a link to Google', async () => {
    const s = setup(), o = await s.owner(), put = (googleReview: string) => s.call('PUT', 'owner/settings', { googleReview }, o)
    for (const bad of ['https://google.evil.com/x', 'https://evil.com/google.com', 'http://g.page/x', 'g.page/x']) expect(await put(bad)).toMatchObject({ status: 400, body: { error: 'googleReview' } })
    for (const good of [LINK, 'https://search.google.com/local/writereview?placeid=1', 'https://maps.app.goo.gl/x', 'https://www.google.co.il/maps/x', '']) expect((await put(good)).status).toBe(200)
  })
})

describe('come back', () => {
  const visit = async (s: S, o: string, date: string) => { s.setNow(at('08:00', addDays(date, -1))); const b = (await s.book({ date })).body.booking; await on(s, b.code); s.setNow(at('10:00', date)); await finish(s, o, b.code); return b }
  const run = async (s: S, date: string) => { s.setNow(at('17:00', date)); await s.api.tick() }
  test('a first visit is asked at the usual weeks, and once more when nothing happens', async () => {
    const s = setup(), o = await s.owner(), b = await visit(s, o, TOMORROW); s.rang.length = 0
    await run(s, addDays(TOMORROW, 28)); expect(s.rang).toHaveLength(1)
    await run(s, addDays(TOMORROW, 55)); expect(s.rang).toHaveLength(1)
    await run(s, addDays(TOMORROW, 56)); await s.api.tick(); await run(s, addDays(TOMORROW, 57)); expect(s.rang).toHaveLength(2)
    expect(s.rang[1].url).toBe('/book?again=' + b.code); expect(s.rang[1].body).not.toBe(s.rang[0].body)
  })
  test('someone who comes every two weeks is asked when they are late for that', async () => {
    const s = setup(), o = await s.owner()
    for (const n of [0, 14, 28]) await visit(s, o, addDays(TOMORROW, n))
    s.rang.length = 0; await run(s, addDays(TOMORROW, 28 + 15)); expect(s.rang).toEqual([])
    await run(s, addDays(TOMORROW, 28 + 16)); expect(s.rang).toHaveLength(1)
  })
  test('nothing more once they have booked, and the second one can be switched off', async () => {
    const s = setup(), o = await s.owner(); await visit(s, o, TOMORROW); await run(s, addDays(TOMORROW, 28)); await s.book({ date: addDays(TOMORROW, 50), via: 'back' }); s.rang.length = 0
    await run(s, addDays(TOMORROW, 56)); expect(s.rang).toEqual([])
    const z = setup(), p = await z.owner(); await visit(z, p, TOMORROW); await z.call('PUT', 'owner/settings', { backWeeks: 0 }, p); await run(z, addDays(TOMORROW, 28)); z.rang.length = 0; await run(z, addDays(TOMORROW, 56)); expect(z.rang).toEqual([])
  })
})
