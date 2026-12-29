import { describe, expect, test } from 'vitest'
import { createPlatform } from '../server/platform.ts'
import { MemoryStore } from '../server/store.ts'
import { NOW, TOMORROW } from './helpers.ts'

function platform(opts: { setupCode?: string; smsOn?: boolean; store?: MemoryStore } = {}) {
  const store = opts.store ?? new MemoryStore(), sent: { to: string; text: string }[] = []
  let now = NOW
  const app = createPlatform({ store, sms: { on: !!opts.smsOn, send: async (to, text) => { sent.push({ to, text }); return true } }, now: () => now, setupCode: opts.setupCode })
  const call = async (method: string, path: string, body?: unknown, token = '', ip = '1.1.1.1') => {
    const res = await app.fetch(new Request('https://fade.test/api/' + path, { method, headers: { 'x-nf-client-connection-ip': ip, ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }))
    const type = res.headers.get('content-type') ?? ''
    return { status: res.status, body: type.includes('json') ? await res.json() as any : null }
  }
  const admin = async () => (await call('POST', 'platform/admin/setup', { pin: '90210555', setupCode: opts.setupCode })).body.token as string
  const join = (over: object = {}, ip?: string) => call('POST', 'platform/join', { name: 'Corner Chair', area: 'Old Town', kind: 'shop', owner: 'Rami', phone: '0591112222', pin: '555123', barber: 'Rami', lang: 'en', ...over }, '', ip)
  const live = async (token: string, over: object = {}, ip?: string) => { const r = await join(over, ip); await call('PUT', 'platform/admin/shops/' + r.body.shop, { status: 'live' }, token); return r.body as { shop: string; token: string } }
  const book = (shop: string, over: object = {}) => call('POST', `s/${shop}/bookings`, { name: 'Sami', phone: '0591234567', serviceIds: ['svc1'], barberId: 'any', date: TOMORROW, start: 600, lang: 'en', ...over })
  return { store, call, admin, join, live, book, sent, app, setNow: (d: Date) => { now = d } }
}

describe('the first shop', () => {
  test('keeps its address, its data and its staff', async () => {
    const p = platform(), owner = (await p.call('POST', 'auth/setup', { pin: '482913' })).body.token
    expect((await p.call('GET', 'staff/state', undefined, owner)).body.settings.shopName).toBe('Fadeline')
    const list = (await p.call('GET', 'platform/shops')).body.shops
    expect(list.map((x: any) => x.id)).toEqual(['main'])
    expect((await p.call('GET', 's/main/config')).body.settings.shopName).toBe('Fadeline')
  })
  test('takes no bookings until somebody owns it, because its first barbers are only examples', async () => {
    const p = platform({ setupCode: 'open-sesame' }), person = { name: 'Sami', phone: '0591234567', serviceIds: ['svc1'] }
    expect((await p.call('GET', 'config')).body).toMatchObject({ live: false, needsSetup: true })
    expect(await p.book('main')).toMatchObject({ status: 403, body: { error: 'notLive' } })
    expect((await p.call('POST', 'queue', person)).body.error).toBe('notLive')
    expect((await p.call('POST', 'waitlist', { ...person, date: TOMORROW, barberId: 'any' })).body.error).toBe('notLive')
    await p.call('POST', 'auth/setup', { pin: '482913', setupCode: 'open-sesame' })
    expect((await p.call('GET', 'config')).body).toMatchObject({ live: true, needsSetup: false })
    expect((await p.book('main')).status).toBe(201)
  })
})

describe('opening a shop', () => {
  test('a new shop waits: its owner can set it up, nobody can find it or book it', async () => {
    const p = platform({ smsOn: true }), r = await p.join()
    expect(r.status).toBe(201); expect(r.body.shop).toBe('corner-chair')
    const state = await p.call('GET', 's/corner-chair/staff/state', undefined, r.body.token)
    expect(state.body.session.role).toBe('owner'); expect(state.body.settings.shopName).toBe('Corner Chair'); expect(state.body.barbers.map((b: any) => b.name)).toEqual(['Rami'])
    expect((await p.call('GET', 'platform/shops')).body.shops.map((x: any) => x.id)).toEqual(['main'])
    expect((await p.call('GET', 's/corner-chair/config')).body.live).toBe(false)
    expect(await p.book('corner-chair')).toMatchObject({ status: 403, body: { error: 'notLive' } })
    expect((await p.call('POST', 's/corner-chair/queue', { name: 'A', phone: '0591234567', serviceIds: ['svc1'] })).body.error).toBe('notLive')
    await p.call('POST', 's/corner-chair/staff/bookings', { name: 'Z', phone: '0597776666', serviceIds: ['svc1'], barberId: state.body.barbers[0].id, date: TOMORROW, start: 600, notify: true }, r.body.token)
    expect(p.sent).toEqual([])
  })
  test('once approved it is listed and bookable, and links point to its own pages', async () => {
    const p = platform({ smsOn: true }), admin = await p.admin(), { shop } = await p.live(admin)
    const card = (await p.call('GET', 'platform/shops')).body.shops.find((x: any) => x.id === shop)
    expect(card).toMatchObject({ name: 'Corner Chair', area: 'Old Town', kind: 'shop', barbers: 1, from: 40 })
    expect((await p.book(shop)).status).toBe(201)
    expect(p.sent.at(-1)!.text).toContain('https://fade.test/s/corner-chair/my')
  })
  test('two shops with one name get two addresses, and a name in Arabic still gets one', async () => {
    const p = platform()
    expect((await p.join()).body.shop).toBe('corner-chair')
    expect((await p.join({ phone: '0592223333' })).body.shop).toBe('corner-chair-2')
    const ar = (await p.join({ name: 'صالون الكرسي', phone: '0593334444' })).body.shop
    expect(ar).toMatch(/^[a-z0-9-]{3,}$/); expect(ar).not.toBe('main')
  })
  test('needs a name, a phone, a barber and a long enough PIN, and cannot be spammed', async () => {
    const p = platform()
    expect((await p.join({ name: ' ' })).body.error).toBe('name'); expect((await p.join({ phone: '12' })).body.error).toBe('phone'); expect((await p.join({ pin: '1234' })).body.error).toBe('pinShort')
    for (let i = 0; i < 4; i++) await p.join({}, '9.9.9.9')
    expect((await p.join({}, '9.9.9.9')).status).toBe(429)
  })
})

describe('shops never see each other', () => {
  test('a key for one shop opens no other, and bookings stay where they were made', async () => {
    const p = platform(), admin = await p.admin(), a = await p.live(admin), b = await p.live(admin, { name: 'Second Chair', phone: '0592223333' })
    await p.book(a.shop)
    expect((await p.call('GET', `s/${b.shop}/staff/state`, undefined, a.token)).status).toBe(401)
    expect((await p.call('GET', 'staff/state', undefined, a.token)).status).toBe(401)
    expect((await p.call('GET', `s/${a.shop}/staff/state`, undefined, a.token)).body.bookings).toHaveLength(1)
    expect((await p.call('GET', `s/${b.shop}/staff/state`, undefined, b.token)).body.bookings).toHaveLength(0)
    expect((await p.call('GET', `s/${a.shop}/staff/state`, undefined, admin)).status).toBe(401)
  })
  test('a made-up address is not a shop', async () => {
    const p = platform()
    for (const id of ['nope', 'directory', 'constructor', '__proto__']) expect((await p.call('GET', `s/${id}/config`)).status).toBe(404)
  })
  test('the public list says nothing private', async () => {
    const p = platform(), admin = await p.admin(); await p.live(admin)
    const raw = JSON.stringify((await p.call('GET', 'platform/shops')).body)
    for (const secret of ['0591112222', 'pinHash', 'PinHash', 'secret', 'commission', 'contact']) expect(raw).not.toContain(secret)
  })
})

describe('the admin', () => {
  test('is made once, by whoever holds the setup code', async () => {
    const p = platform({ setupCode: 'blade' })
    expect((await p.call('POST', 'platform/admin/setup', { pin: '90210555', setupCode: 'no' })).status).toBe(403)
    expect(await p.admin()).toBeTruthy()
    expect((await p.call('POST', 'platform/admin/setup', { pin: '11111111', setupCode: 'blade' })).body.error).toBe('alreadySetUp')
  })
  test('without a setup code, only the first shop\'s owner can become admin', async () => {
    const p = platform(), owner = (await p.call('POST', 'auth/setup', { pin: '482913' })).body.token
    expect((await p.call('POST', 'platform/admin/setup', { pin: '90210555' })).status).toBe(403)
    expect((await p.call('POST', 'platform/admin/setup', { pin: '90210555' }, owner)).status).toBe(200)
  })
  test('nobody else can use the admin routes, and guessing the PIN is stopped', async () => {
    const p = platform(); await p.admin(); const r = await p.join()
    expect((await p.call('GET', 'platform/admin/state')).status).toBe(401)
    expect((await p.call('PUT', 'platform/admin/shops/' + r.body.shop, { status: 'live' }, r.body.token)).status).toBe(401)
    for (let i = 0; i < 5; i++) expect((await p.call('POST', 'platform/admin/login', { pin: '000000' })).status).toBe(401)
    expect((await p.call('POST', 'platform/admin/login', { pin: '90210555' })).status).toBe(429)
    expect((await p.call('POST', 'platform/admin/login', { pin: '90210555' }, '', '2.2.2.2')).status).toBe(200)
  })
  test('sees how each shop is doing, not who its clients are', async () => {
    const p = platform(), admin = await p.admin(), { shop } = await p.live(admin); await p.book(shop)
    const s = (await p.call('GET', 'platform/admin/state', undefined, admin)).body, row = s.shops.find((x: any) => x.id === shop)
    expect(row).toMatchObject({ status: 'live', contact: { name: 'Rami', phone: '0591112222' }, bookings: 1 })
    expect(JSON.stringify(s)).not.toContain('Sami'); expect(JSON.stringify(s)).not.toContain('0591234567')
    expect(s.log[0]).toMatchObject({ what: 'live', shop })
  })
  test('can pause a shop: it leaves the list and takes no bookings, its staff keep their data', async () => {
    const p = platform(), admin = await p.admin(), { shop, token } = await p.live(admin); await p.book(shop)
    await p.call('PUT', 'platform/admin/shops/' + shop, { status: 'paused' }, admin)
    expect((await p.call('GET', 'platform/shops')).body.shops.some((x: any) => x.id === shop)).toBe(false)
    expect((await p.book(shop, { start: 700, phone: '0598887777' })).body.error).toBe('notLive')
    expect((await p.call('GET', `s/${shop}/staff/state`, undefined, token)).body.bookings).toHaveLength(1)
  })
  test('can add a shop for someone, who then makes their own PIN once with the invite', async () => {
    const p = platform({ setupCode: 'blade' }), admin = await p.admin()
    const r = (await p.call('POST', 'platform/admin/shops', { name: 'New Place', area: 'Harbour', kind: 'solo', barber: 'Laith', phone: '0594445555' }, admin)).body
    expect((await p.call('GET', `s/${r.shop}/config`)).body.needsSetup).toBe(true)
    expect((await p.call('POST', `s/${r.shop}/auth/setup`, { pin: '771177', setupCode: 'blade' })).status).toBe(403)
    expect((await p.call('POST', `s/${r.shop}/auth/setup`, { pin: '771177', setupCode: r.invite })).status).toBe(200)
    expect((await p.call('POST', `s/${r.shop}/auth/setup`, { pin: '771178', setupCode: r.invite })).status).toBe(403)
  })
  test('can let a locked-out owner back in: old sessions end, a new invite starts', async () => {
    const p = platform(), admin = await p.admin(), { shop, token } = await p.live(admin)
    const { invite } = (await p.call('POST', `platform/admin/shops/${shop}/invite`, {}, admin)).body
    expect((await p.call('GET', `s/${shop}/staff/state`, undefined, token)).status).toBe(401)
    expect((await p.call('POST', 'auth/setup', { pin: '771177', setupCode: invite })).status).toBe(200) // the first shop is its own shop
    expect((await p.call('POST', `s/${shop}/auth/setup`, { pin: '771177', setupCode: 'WRONG' })).status).toBe(403)
    expect((await p.call('POST', `s/${shop}/auth/setup`, { pin: '771177', setupCode: invite })).status).toBe(200)
  })
  test('can turn away a shop that is waiting, but never delete one that has opened', async () => {
    const p = platform(), admin = await p.admin(), waiting = (await p.join()).body.shop, open = (await p.live(admin, { name: 'Open One', phone: '0592223333' })).shop
    expect((await p.call('DELETE', 'platform/admin/shops/' + waiting, undefined, admin)).status).toBe(200)
    expect((await p.call('GET', `s/${waiting}/config`)).status).toBe(404)
    expect((await p.call('DELETE', 'platform/admin/shops/' + open, undefined, admin)).body.error).toBe('stillOpen')
    expect((await p.call('DELETE', 'platform/admin/shops/main', undefined, admin)).body.error).toBe('stillOpen')
  })
})

describe('running every shop', () => {
  test('reminders go out for each live shop, with that shop\'s link', async () => {
    const p = platform({ smsOn: true }), admin = await p.admin(), { shop } = await p.live(admin); await p.book(shop); p.sent.length = 0
    p.setNow(new Date('2026-01-07T06:30:00Z')); await p.app.tick('https://fade.test')
    expect(p.sent).toHaveLength(1); expect(p.sent[0].text).toContain('/s/corner-chair/my')
  })
  test('one shop in trouble does not stop the others', async () => {
    const p = platform({ smsOn: true }), admin = await p.admin(), a = await p.live(admin), b = await p.live(admin, { name: 'Second Chair', phone: '0592223333' }); await p.book(b.shop); p.sent.length = 0
    const found = await p.store.get(`s/${a.shop}/db`); await p.store.set(`s/${a.shop}/db`, { broken: true, version: 5 }, found!.etag)
    p.setNow(new Date('2026-01-07T06:30:00Z')); await p.app.tick('https://fade.test')
    expect(p.sent).toHaveLength(1)
    expect((await p.call('GET', 'platform/shops')).body.shops.map((x: any) => x.id)).toContain(b.shop)
  })
  test('a shop whose data is far along is described by what it offers now', async () => {
    const p = platform(), admin = await p.admin(), { shop, token } = await p.live(admin)
    await p.call('PUT', `s/${shop}/owner/settings`, { shopName: 'Corner Chair', shopNameAr: 'كرسي الزاوية', area: 'Harbour', lat: 31.9, lng: 35.2 }, token)
    p.setNow(new Date(NOW.getTime() + 120e3))
    expect((await p.call('GET', 'platform/shops')).body.shops.find((x: any) => x.id === shop)).toMatchObject({ nameAr: 'كرسي الزاوية', area: 'Harbour', lat: 31.9, lng: 35.2, next: { date: '2026-01-06', start: 540 } })
  })
})
