import { describe, expect, test } from 'vitest'
import { createPlatform } from '../server/platform.ts'
import { MemoryStore } from '../server/store.ts'
import { NOW, setup, TODAY, TOMORROW } from './helpers.ts'

const DAY = '2026-06-19', phone = '0591234567', pack = { name: 'Groom', price: 400, people: 3, extra: 60, minutes: 120, extraMinutes: 20, travel: 100, deposit: 150, place: 'both' }
async function wedding(over: object = {}) {
  const s = setup(), owner = await s.owner(), packageId = (await s.call('PUT', 'owner/packages/new', pack, owner)).body.id
  const { code } = (await s.call('POST', 'weddings', { name: 'Majd', phone, lang: 'en', packageId, barberId: 'any', date: DAY, ready: 960, place: 'shop', people: 3 })).body
  const state = async () => (await s.call('GET', 'staff/state', undefined, owner)).body, id = (await state()).weddings[0].id
  const offer = (v: object = {}) => s.call('POST', 'staff/weddings/' + id, { action: 'offer', price: 400, deposit: 150, start: 780, end: 900, barberIds: ['b1', 'b2'], ...over, ...v }, owner)
  const find = async () => (await s.call('POST', 'weddings/find', { code, phone })).body, accept = (seen: object) => s.call('POST', 'weddings/answer', { code, phone, action: 'accept', seen })
  await offer()
  return { ...s, token: owner, state, offer, find, accept, yes: async () => accept((await find()).offer) }
}

test('a barber who writes a note on a client still does not learn what they spent', async () => {
  const s = setup(), owner = await s.owner(), me = await s.barber(owner), { id } = (await s.book()).body
  const booking = (await s.call('GET', 'staff/state', undefined, owner)).body.bookings.find((b: any) => b.code) ?? { id }
  await s.call('POST', 'staff/bookings/' + booking.id, { action: 'finish', payment: { amount: 60, tip: 0, method: 'cash' } }, owner)
  const client = (await s.call('GET', 'staff/state', undefined, owner)).body.customers[0]; expect(client.spent).toBe(60)
  const r = await s.call('PUT', 'staff/customers/' + client.id, { note: 'short sides' }, me)
  expect(r.body).toMatchObject({ note: 'short sides', spent: 0 })
})

describe('a wedding offer', () => {
  test('is accepted as it was read, not as it was changed since', async () => {
    const s = await wedding(), seen = (await s.find()).offer
    await s.offer({ price: 900 })
    expect(await s.accept(seen)).toMatchObject({ status: 409, body: { error: 'offerChanged' } }); expect((await s.state()).bookings).toHaveLength(0)
    const again = await s.accept((await s.find()).offer); expect(again.status).toBe(200); expect((await s.state()).bookings[0].price).toBe(900)
  })
  test('does not book a trial cut on a day that has gone', async () => {
    const s = await wedding({ trial: { date: '2026-01-08', start: 600 } })
    s.setNow(new Date('2026-01-10T06:00:00Z')); expect((await s.yes()).status).toBe(200)
    expect((await s.state()).bookings.map((b: any) => b.date)).toEqual([DAY])
  })
  test('takes the trial cut with it when the wedding is cancelled', async () => {
    const s = await wedding({ trial: { date: '2026-06-10', start: 600 } }); await s.yes()
    const lead = (await s.state()).bookings.find((b: any) => b.wedding); await s.call('POST', 'staff/bookings/' + lead.id, { action: 'cancel' }, s.token)
    expect((await s.state()).bookings.map((b: any) => b.status)).toEqual(['cancelled', 'cancelled'])
  })
  test('goes back to the shop when the barber closes that day before the groom answers', async () => {
    const s = await wedding(); await s.call('PUT', 'staff/schedule', { barberId: 'b2', dates: [{ date: DAY, closed: true, open: 0, close: 0 }] }, s.token)
    expect((await s.find()).status).toBe('new')
  })
})

describe('taking time off asks about everyone booked in it', () => {
  test('the second barber of a wedding too', async () => {
    const s = await wedding(); await s.yes()
    const body = { barberId: 'b2', dates: [{ date: DAY, closed: true, open: 0, close: 0 }] }, r = await s.call('PUT', 'staff/schedule', body, s.token)
    expect(r.body).toMatchObject({ saved: false, affected: [{ name: 'Majd', barberId: 'b2', start: 780 }] })
    // There is nobody else to do it, so it stays and the staff are told.
    expect((await s.call('PUT', 'staff/schedule', { ...body, then: 'swap' }, s.token)).body).toMatchObject({ saved: true, left: [{ name: 'Majd' }] })
  })
  test('people booked outside working hours, and people kept once before', async () => {
    const s = setup(), owner = await s.owner(); await s.book()
    const off = { barberId: 'b1', dates: [{ date: TOMORROW, closed: true, open: 0, close: 0 }] }
    expect((await s.call('PUT', 'staff/schedule', { ...off, then: 'keep' }, owner)).body.saved).toBe(true)
    const block = await s.call('POST', 'staff/blocks', { ask: true, barberId: 'b1', date: TOMORROW, until: '2026-01-20', start: 0, end: 1440 }, owner)
    expect(block.body).toMatchObject({ saved: false, affected: [{ name: 'Sami' }] })
  })
  test('nobody is asked about twice for one change', async () => {
    const s = setup(), owner = await s.owner(); await s.book(); await s.call('PUT', 'staff/schedule', { barberId: 'b1', dates: [{ date: TOMORROW, closed: true, open: 0, close: 0 }], then: 'keep' }, owner)
    expect((await s.call('PUT', 'staff/schedule', { barberId: 'b1', gap: 10 }, owner)).body.saved).toBe(true)
  })
})

test('a deposit for a wedding two years off is still in this month\'s report after it is filed away', async () => {
  const s = await wedding(); await s.yes(); void TODAY
  const lead = (await s.state()).bookings.find((b: any) => b.wedding); await s.call('POST', 'staff/bookings/' + lead.id, { action: 'deposit', amount: 150, method: 'cash' }, s.token)
  const found = await s.store.get<any>('db'), db = found!.value, b = { ...db.bookings.find((x: any) => x.wedding), date: '2027-12-20' }
  db.bookings = []; await s.store.set('db', db, found!.etag); await s.store.set('archive/2027-12', [b], null)
  expect((await s.call('GET', 'staff/report?from=2026-01-01&to=2026-01-31', undefined, s.token)).body.byMethod.cash).toBe(150)
})

describe('many shops', () => {
  const start = (store = new MemoryStore()) => {
    const sent: string[] = [], app = createPlatform({ store, sms: { on: true, send: async to => { sent.push(to); return true } }, now: () => NOW })
    const call = async (method: string, path: string, body?: unknown, token = '', ip = '1.1.1.1') => { const r = await app.fetch(new Request('https://fade.test/api/' + path, { method, headers: { 'x-nf-client-connection-ip': ip, ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) })); return { status: r.status, body: await r.json() as any } }
    const join = (name: string, over: object = {}, ip?: string) => call('POST', 'platform/join', { name, kind: 'shop', owner: 'Rami', phone: '0591112222', pin: '555123', barber: 'Rami', lang: 'en', ...over }, '', ip)
    return { store, sent, call, join }
  }
  test('someone reading the new shop while it is being made does not spoil it', async () => {
    const s = start(), set = s.store.set.bind(s.store); let peeked = false
    s.store.set = async (key, value, etag) => { const ok = await set(key, value, etag); if (!peeked && key === 'directory' && (value as any).shops.length > 1) { peeked = true; await s.call('GET', 's/corner-chair/config') } return ok }
    const r = await s.join('Corner Chair')
    expect(peeked).toBe(true); expect((await s.call('GET', 's/corner-chair/staff/state', undefined, r.body.token)).body.settings.shopName).toBe('Corner Chair')
  })
  test('two shops of the same name at the same moment each get their own address', async () => {
    const s = start(), made = await Promise.all([s.join('Corner Chair'), s.join('Corner Chair', { barber: 'Dana' }, '2.2.2.2')])
    expect(new Set(made.map(r => r.body.shop)).size).toBe(2)
    for (const [k, name] of ['Rami', 'Dana'].entries()) expect((await s.call('GET', `s/${made[k].body.shop}/staff/state`, undefined, made[k].body.token)).body.barbers[0].name).toBe(name)
  })
  test('a PIN typed with a space after it works', async () => {
    const s = start(), r = await s.join('Corner Chair', { pin: '555123 ' })
    expect(r.status).toBe(201); expect((await s.call('POST', 's/corner-chair/auth/login', { who: 'owner', pin: '555123' })).status).toBe(200)
  })
  test('one phone gets at most eight texts a day, whatever number of shops it books at', async () => {
    const s = start(), admin = (await s.call('POST', 'platform/admin/setup', { pin: '90210555' })).body.token, shops: string[] = []
    for (const name of ['One Chair', 'Two Chair', 'Six Chair', 'Ten Chair']) { const { shop } = (await s.join(name)).body; shops.push(shop); await s.call('PUT', 'platform/admin/shops/' + shop, { status: 'live' }, admin) }
    s.sent.length = 0
    for (const shop of shops) for (let k = 0; k < 3; k++) expect((await s.call('POST', `s/${shop}/bookings`, { name: 'Sami', phone, serviceIds: ['svc1'], barberId: 'any', date: `2026-01-${['07', '08', '12'][k]}`, start: 600, lang: 'en' })).status).toBe(201)
    expect(s.sent).toHaveLength(8)
  })
})
