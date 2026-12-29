import { describe, expect, test } from 'vitest'
import { NOW, setup, TODAY, TOMORROW } from './helpers.ts'

describe('booking', () => {
  test('books a chair and hands back a code', async () => {
    const s = setup(); const r = await s.book()
    expect(r.status).toBe(201)
    expect(r.body.booking).toMatchObject({ barberId: 'b1', date: TOMORROW, start: 600, end: 630, price: 60, status: 'booked' })
    expect(r.body.booking.code).toMatch(/^[A-Z2-9]{6}$/)
  })
  test('twenty people racing for one chair: exactly one gets it', async () => {
    const s = setup()
    const all = await Promise.all(Array.from({ length: 20 }, (_, i) => s.book({ phone: '05912345' + (10 + i) }, '9.9.9.' + i)))
    expect(all.filter(r => r.status === 201)).toHaveLength(1)
    expect(all.filter(r => r.status === 409)).toHaveLength(19)
  })
  test('"any" picks whoever is free, with the lighter day first', async () => {
    const s = setup(); await s.book({ start: 900 })
    expect((await s.book({ barberId: 'any', phone: '0591111111' })).body.booking.barberId).toBe('b2')
  })
  test('refuses the past, bad phones, empty names and unknown services', async () => {
    const s = setup()
    expect((await s.book({ date: '2026-01-05' })).status).toBe(409)
    expect((await s.book({ phone: 'abc' })).body.error).toBe('phone')
    expect((await s.book({ name: '  ' })).body.error).toBe('name')
    expect((await s.book({ serviceIds: ['nope'] })).body.error).toBe('service')
    expect((await s.book({ serviceIds: [] })).body.error).toBe('service')
  })
  test('one phone cannot fill the book', async () => {
    const s = setup()
    for (const start of [540, 600, 660]) expect((await s.book({ start })).status).toBe(201)
    expect((await s.book({ start: 720 })).body.error).toBe('tooMany')
  })
  test('config says when each barber is next free', async () => {
    const s = setup(); await s.book({ date: TODAY, start: 540 })
    expect((await s.call('GET', 'config')).body.nextFree).toEqual({ b1: { date: TODAY, start: 570 }, b2: { date: TODAY, start: 540 } })
  })
  test('config never leaks pins, secrets or commission', async () => {
    const s = setup(); await s.owner()
    const text = JSON.stringify((await s.call('GET', 'config')).body)
    for (const word of ['pin', 'secret', 'commission', 'Hash']) expect(text.toLowerCase()).not.toContain(word.toLowerCase())
  })
})

describe('my booking', () => {
  test('needs both the code and the phone, in any phone format', async () => {
    const s = setup(); const { code } = (await s.book()).body.booking
    expect((await s.call('POST', 'my/find', { code, phone: '0590000000' })).status).toBe(404)
    const ok = await s.call('POST', 'my/find', { code: code.toLowerCase(), phone: '+972 59-123-4567' })
    expect(ok.body).toMatchObject({ canChange: true, loyalty: { every: 10, stamps: 0, free: false } })
  })
  test('moves to a free time but not a taken one', async () => {
    const s = setup(); const { code } = (await s.book()).body.booking
    await s.book({ start: 660, phone: '0592222222' })
    const move = (start: number) => s.call('POST', 'my/move', { code, phone: '0591234567', date: TOMORROW, start, barberId: 'b1' })
    expect((await move(660)).status).toBe(409)
    expect((await move(615)).body.booking).toMatchObject({ start: 615, end: 645 })
  })
  test('cancelling inside the notice window is refused', async () => {
    const s = setup(); const { code } = (await s.book({ date: TODAY, start: 660 })).body.booking
    s.setNow(new Date(NOW.getTime() + 2 * 3600e3))
    expect((await s.call('POST', 'my/cancel', { code, phone: '0591234567' })).body.error).toBe('tooLate')
  })
  test('a cancellation tells the first person on the waitlist', async () => {
    const s = setup({ smsOn: true }); const { code } = (await s.book()).body.booking
    await s.call('POST', 'waitlist', { name: 'Yazan', phone: '0593333333', serviceIds: ['svc1'], barberId: 'any', date: TOMORROW, lang: 'en' })
    await s.call('POST', 'my/cancel', { code, phone: '0591234567' })
    expect(s.sent.some(m => m.to.endsWith('593333333') && m.text.includes('opened'))).toBe(true)
  })
})

describe('staff access', () => {
  test('no default pin: the first visit sets it, once', async () => {
    const s = setup()
    expect((await s.call('POST', 'auth/login', { who: 'owner', pin: '1234' })).status).toBe(401)
    expect((await s.call('POST', 'auth/setup', { pin: '1234' })).body.error).toBe('pinShort')
    expect((await s.call('POST', 'auth/setup', { pin: '482913' })).status).toBe(200)
    expect((await s.call('POST', 'auth/setup', { pin: '999999' })).status).toBe(403)
  })
  test('a setup code, when configured, is required', async () => {
    const s = setup({ setupCode: 'lather' })
    expect((await s.call('POST', 'auth/setup', { pin: '482913' })).body.error).toBe('setupCode')
    expect((await s.call('POST', 'auth/setup', { pin: '482913', setupCode: 'lather' })).status).toBe(200)
  })
  test('five wrong pins lock the door, even for the right one, then it opens again', async () => {
    const s = setup(); await s.owner()
    for (let i = 0; i < 5; i++) await s.call('POST', 'auth/login', { who: 'owner', pin: '000000' })
    expect((await s.call('POST', 'auth/login', { who: 'owner', pin: '482913' })).status).toBe(429)
    s.setNow(new Date(NOW.getTime() + 16 * 60e3))
    expect((await s.call('POST', 'auth/login', { who: 'owner', pin: '482913' })).status).toBe(200)
  })
  test('staff and owner routes are closed without a token, and to forged ones', async () => {
    const s = setup(); await s.owner()
    expect((await s.call('GET', 'staff/state')).status).toBe(401)
    expect((await s.call('GET', 'staff/state', undefined, 'a.b')).status).toBe(401)
  })
  test('a barber sees only their own bookings and cannot use owner routes', async () => {
    const s = setup(); const o = await s.owner(); const b = await s.barber(o)
    await s.book(); await s.book({ barberId: 'b2', phone: '0592222222' })
    const state = (await s.call('GET', 'staff/state', undefined, b)).body
    expect(state.bookings.map((x: any) => x.barberId)).toEqual(['b1'])
    expect(state.customers).toHaveLength(1)
    expect((await s.call('PUT', 'owner/settings', { shopName: 'Mine' }, b)).status).toBe(403)
    const other = (await s.call('GET', 'staff/state', undefined, o)).body.bookings.find((x: any) => x.barberId === 'b2')
    expect((await s.call('POST', `staff/bookings/${other.id}`, { action: 'cancel' }, b)).status).toBe(404)
    expect((await s.call('POST', 'staff/blocks', { barberId: 'b2', date: TOMORROW, start: 600, end: 660 }, b)).body.block.barberId).toBe('b1')
    expect(JSON.stringify(state)).not.toContain('pinHash')
  })
  test('changing a pin or deactivating a barber ends their session', async () => {
    const s = setup(); const o = await s.owner(); const b = await s.barber(o)
    expect((await s.call('GET', 'staff/state', undefined, b)).status).toBe(200)
    await s.call('PUT', 'owner/barbers/b1', { pin: '555111' }, o)
    expect((await s.call('GET', 'staff/state', undefined, b)).status).toBe(401)
    const b2 = await s.barber(o, 'b2'); await s.call('PUT', 'owner/barbers/b2', { active: false }, o)
    expect((await s.call('GET', 'staff/state', undefined, b2)).status).toBe(401)
  })
})

describe('the visit', () => {
  const visit = async (s: ReturnType<typeof setup>, token: string, start: number, pay = {}) => {
    const { booking } = (await s.call('POST', 'staff/bookings', { name: 'Sami', phone: '0591234567', serviceIds: ['svc1'], barberId: 'b1', date: TOMORROW, start }, token)).body
    await s.call('POST', `staff/bookings/${booking.id}`, { action: 'start' }, token)
    return s.call('POST', `staff/bookings/${booking.id}`, { action: 'finish', payment: { amount: 60, tip: 10, method: 'cash', free: false, ...pay } }, token)
  }
  test('finishing records money, a visit and a stamp', async () => {
    const s = setup(); const o = await s.owner(); await visit(s, o, 600)
    const c = (await s.call('GET', 'staff/state', undefined, o)).body.customers[0]
    expect(c).toMatchObject({ visits: 1, stamps: 1, spent: 60 })
    const rep = (await s.call('GET', `staff/report?from=${TODAY}&to=${TOMORROW}`, undefined, o)).body
    expect(rep).toMatchObject({ revenue: 60, tips: 10, visits: 1 })
    expect(rep.byBarber[0]).toMatchObject({ barberId: 'b1', commission: 30 })
  })
  test('finishing twice does not count twice, and undo takes it back', async () => {
    const s = setup(); const o = await s.owner(); const r = await visit(s, o, 600)
    expect((await s.call('POST', `staff/bookings/${r.body.booking.id}`, { action: 'finish', payment: { amount: 60, tip: 0, method: 'cash' } }, o)).status).toBe(409)
    await s.call('POST', `staff/bookings/${r.body.booking.id}`, { action: 'undo' }, o)
    expect((await s.call('GET', 'staff/state', undefined, o)).body.customers[0]).toMatchObject({ visits: 0, stamps: 0, spent: 0 })
  })
  test('the free cut needs a full card and then spends it', async () => {
    const s = setup(); const o = await s.owner(); await s.call('PUT', 'owner/settings', { loyaltyEvery: 2 }, o)
    expect((await visit(s, o, 540, { free: true })).body.error).toBe('noFreeCut')
    await visit(s, o, 600); await visit(s, o, 660)
    const free = await visit(s, o, 720, { free: true })
    expect(free.body.booking.payment).toMatchObject({ amount: 0, free: true })
    expect((await s.call('GET', 'staff/state', undefined, o)).body.customers[0].stamps).toBe(0)
  })
  test('a review only after the visit, once, and hidden until approved', async () => {
    const s = setup(); const o = await s.owner(); const { booking } = (await s.book()).body
    const review = () => s.call('POST', 'my/review', { code: booking.code, phone: '0591234567', rating: 5, text: 'Clean' })
    expect((await review()).status).toBe(409)
    const id = (await s.call('GET', 'staff/state', undefined, o)).body.bookings[0].id
    await s.call('POST', `staff/bookings/${id}`, { action: 'finish', payment: { amount: 60, tip: 0, method: 'card' } }, o)
    expect((await review()).status).toBe(200); expect((await review()).status).toBe(409)
    expect((await s.call('GET', 'config')).body.reviews).toEqual([])
    const rid = (await s.call('GET', 'staff/state', undefined, o)).body.reviews[0].id
    await s.call('PUT', 'owner/reviews/' + rid, { status: 'shown' }, o)
    expect((await s.call('GET', 'config')).body.rating).toEqual({ average: 5, count: 1 })
  })
})

describe('walk-in queue', () => {
  test('join, watch the place shrink, get called into the chair', async () => {
    const s = setup({ now: new Date('2026-01-06T10:00:00Z') }); const o = await s.owner()
    const join = (name: string, phone: string) => s.call('POST', 'queue', { name, phone, serviceIds: ['svc1'], barberId: 'any', lang: 'en' })
    await join('A', '0591111111'); const b = (await join('B', '0592222222')).body
    expect(b).toMatchObject({ ahead: 1, status: 'waiting' })
    expect((await join('B', '0592222222')).body.error).toBe('inQueue')
    const first = (await s.call('GET', 'staff/state', undefined, o)).body.queue[0]
    const seated = await s.call('POST', `staff/queue/${first.id}`, { action: 'seat', barberId: 'b1' }, o)
    expect(seated.body.booking).toMatchObject({ status: 'inChair', source: 'queue', barberId: 'b1', date: TODAY })
    expect((await s.call('GET', 'queue/' + b.code)).body.ahead).toBe(0)
  })
  test('closed when the shop is closed or the owner turns it off', async () => {
    const s = setup({ now: new Date('2026-01-06T22:00:00Z') })
    expect((await s.call('POST', 'queue', { name: 'A', phone: '0591111111', serviceIds: ['svc1'], barberId: 'any' })).body.error).toBe('queueClosed')
  })
})

describe('messages', () => {
  test('without SMS a message is logged as not sent, never as sent', async () => {
    const s = setup(); const o = await s.owner(); await s.book()
    expect((await s.call('GET', 'staff/state', undefined, o)).body.messages[0]).toMatchObject({ kind: 'confirm', status: 'notSent' })
  })
  test('fills in the details, in the customer language', async () => {
    const s = setup({ smsOn: true }); await s.book({ lang: 'ar' })
    expect(s.sent[0].text).toContain('10:00'); expect(s.sent[0].text).toMatch(/[\u0600-\u06FF]/); expect(s.sent[0].text).not.toContain('{')
  })
  test('broadcast reaches each person booked that day once', async () => {
    const s = setup({ smsOn: true }); const o = await s.owner(); await s.book(); await s.book({ start: 660 }); await s.book({ barberId: 'b2', phone: '0592222222' })
    s.sent.length = 0
    expect((await s.call('POST', 'owner/broadcast', { date: TOMORROW, text: 'Hi {name}' }, o)).body.count).toBe(2)
    expect(s.sent).toHaveLength(2)
  })
  test('reminders go out once, inside the window', async () => {
    const s = setup({ smsOn: true }); await s.book({ date: TODAY, start: 660 }); s.sent.length = 0
    await s.api.tick(); expect(s.sent).toHaveLength(0)
    s.setNow(new Date(NOW.getTime() + 90 * 60e3)); await s.api.tick(); await s.api.tick()
    expect(s.sent).toHaveLength(1)
  })
})

describe('storage', () => {
  test('imports the old app once: bookings, blocks, services and codes survive', async () => {
    const s = setup()
    await s.store.set('legacy', {
      settings: { shopName: 'BOOK A BARBER', open: '10:00', close: '20:00', currency: '₪', adminPin: '1234' },
      services: [{ id: 'svc9', name: 'Old cut', duration: 30, price: 55, icon: 'x' }], barbers: [{ id: 'b9', name: 'Ziad', specialty: 'Fades', active: true }],
      bookings: [{ id: 'bk1', customerName: 'Rami', phone: '0597777777', serviceId: 'svc9', serviceName: 'Old cut', barberId: 'b9', date: TOMORROW, time: '12:00', endTime: '12:30', status: 'booked', manageCode: 'ABC123' }],
      blocks: [{ id: 'bl1', date: TOMORROW, start: '15:00', end: '16:00', barberId: '', reason: 'Lunch' }], messages: [],
    }, null)
    const cfg = (await s.call('GET', 'config')).body
    expect(cfg.services[0].name).toBe('Old cut'); expect(cfg.needsSetup).toBe(true); expect(cfg.settings.hours[0]).toEqual({ open: 600, close: 1200, closed: false })
    expect((await s.call('POST', 'my/find', { code: 'ABC123', phone: '0597777777' })).body.booking).toMatchObject({ start: 720, end: 750 })
  })
  test('old visits move to an archive, recent ones stay', async () => {
    const s = setup(); await s.book(); s.setNow(new Date('2026-12-01T08:00:00Z')); await s.api.tick()
    expect((await s.store.get<any>('db'))!.value.bookings).toHaveLength(0)
    expect((await s.store.get<any>('archive/2026-01'))!.value).toHaveLength(1)
  })
  test('the phone line only trusts Twilio', async () => {
    const s = setup({ smsOn: true })
    const r = await s.api.fetch(new Request('https://shop.test/twilio/voice-choice', { method: 'POST', body: 'Digits=1&From=%2B1555' }))
    expect(r.status).toBe(403); expect(s.sent).toHaveLength(0)
  })
  test('a photo upload must be a real image and small', async () => {
    const s = setup(); const o = await s.owner()
    expect((await s.call('POST', 'owner/images', { data: 'data:text/html;base64,PHNjcmlwdD4=' }, o)).body.error).toBe('image')
    const ok = await s.call('POST', 'owner/images', { data: 'data:image/png;base64,iVBORw0KGgo=' }, o)
    expect(ok.body.url).toMatch(/^\/api\/img\//)
  })
})
