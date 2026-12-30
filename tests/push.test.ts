import { describe, expect, test } from 'vitest'
import { MemoryStore } from '../server/store.ts'
import { loadDatabase } from '../server/db.ts'
import { encrypt, readSub, webPush } from '../server/push.ts'
import { NOW, phone, setup, TODAY, TOMORROW } from './helpers.ts'

const at = (time: string, date = TODAY) => new Date(`${date}T${time}:00+02:00`)
const bytes = (s: string) => new Uint8Array(Buffer.from(s, 'base64url'))

describe('sending', () => {
  test('a message is locked exactly as the standard says (RFC 8291, appendix A)', async () => {
    const pub = bytes('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8'), part = (a: number) => Buffer.from(pub.slice(a, a + 32)).toString('base64url')
    const jwk = { kty: 'EC', crv: 'P-256', x: part(1), y: part(33) }, algo = { name: 'ECDH', namedCurve: 'P-256' }
    const keys = { publicKey: await crypto.subtle.importKey('jwk', jwk, algo, true, []), privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, algo, true, ['deriveBits']) }
    const body = await encrypt('When I grow up, I want to be a watermelon', phone('x').keys, bytes('DGv6ra1nlYgDCS1FRnbzlw'), keys)
    expect(Buffer.from(body).toString('base64url')).toBe('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN')
  })
  test('goes only to the companies that run phone notifications, never to an address somebody made up', () => {
    for (const ok of ['https://fcm.googleapis.com/fcm/send/a', 'https://web.push.apple.com/a', 'https://updates.push.services.mozilla.com/wpush/v2/a', 'https://wns2-by3p.notify.windows.com/w/?token=a']) expect(readSub({ ...phone('a'), endpoint: ok }), ok).toBeTruthy()
    for (const bad of ['http://fcm.googleapis.com/a', 'https://evil.test/a', 'https://fcm.googleapis.com.evil.test/a', 'https://169.254.169.254/a', 'https://fcm.googleapis.com:8443/a', 'https://me@fcm.googleapis.com/a', '', 7]) expect(readSub({ ...phone('a'), endpoint: bad }), String(bad)).toBeNull()
    expect(readSub({ ...phone('a'), keys: { p256dh: 'x', auth: 'y' } })).toBeNull(); expect(readSub(null)).toBeNull()
  })
  test('is signed with a key that is made once and kept', async () => {
    const store = new MemoryStore(), seen: { url: string; init: RequestInit }[] = []
    let status = 201
    const push = webPush(store, () => NOW, async (url, init) => { seen.push({ url: String(url), init: init! }); return new Response(null, { status }) }), key = await push.key()
    expect(bytes(key).length).toBe(65); expect(await webPush(store).key()).toBe(key)
    const note = { title: 'Fadeline', body: 'Hello', url: '/my', tag: 'a', lang: 'en' as const }
    expect(await push.send(phone('a'), note, { origin: 'https://shop.test', ttl: 60 })).toBe('sent')
    const h = seen[0].init.headers as Record<string, string>, [, jwt, k] = /^vapid t=([^,]+), k=(.+)$/.exec(h.Authorization)!, [head, claims, signature] = jwt.split('.')
    expect(k).toBe(key); expect(h.TTL).toBe('60'); expect(seen[0].init.redirect).toBe('manual')
    expect(JSON.parse(Buffer.from(claims, 'base64url').toString())).toEqual({ aud: 'https://fcm.googleapis.com', exp: NOW.getTime() / 1000 + 12 * 3600, sub: 'https://shop.test' })
    const pub = await crypto.subtle.importKey('raw', bytes(key), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, bytes(signature), new TextEncoder().encode(head + '.' + claims))).toBe(true)
    status = 410; expect(await push.send(phone('a'), note, { origin: '', ttl: 60 })).toBe('gone')
    status = 500; expect(await push.send(phone('a'), note, { origin: '', ttl: 60 })).toBe('failed')
  })
})

describe('a customer', () => {
  const on = (s: ReturnType<typeof setup>, b: any, name = 'sami', lang = 'en') => s.call('POST', 'push', { sub: phone(name), lang, tickets: [{ code: b.code, phone: '0591234567' }] })
  const made = async (s: ReturnType<typeof setup>, over = {}) => (await s.book(over)).body.booking

  test('needs the code and the phone number of the booking', async () => {
    const s = setup(), b = await made(s)
    expect((await s.call('POST', 'push', { sub: phone('x'), tickets: [{ code: b.code, phone: '0590000000' }] })).status).toBe(404)
    expect((await s.call('POST', 'push', { sub: phone('x'), tickets: [] })).status).toBe(404)
    expect((await s.call('POST', 'push', { sub: { endpoint: 'https://evil.test/x' }, tickets: [{ code: b.code, phone: '0591234567' }] })).body.error).toBe('push')
    expect((await on(s, b)).status).toBe(200)
    expect((await s.call('GET', 'push/key')).body).toEqual({ key: 'KEY' })
  })
  test('is reminded the evening before, once, and again shortly before', async () => {
    const s = setup(), b = await made(s); await on(s, b)
    s.setNow(at('17:50')); await s.api.tick('https://shop.test'); expect(s.rang).toEqual([])
    s.setNow(at('18:00')); await s.api.tick('https://shop.test'); s.setNow(at('18:10')); await s.api.tick('https://shop.test')
    expect(s.rang).toHaveLength(1); expect(s.rang[0]).toMatchObject({ to: 'sami', title: 'Fadeline', url: '/my' }); expect(s.rang[0].body).toMatch(/tomorrow at 10:00/)
    s.setNow(at('08:10', TOMORROW)); await s.api.tick('https://shop.test'); await s.api.tick('https://shop.test')
    expect(s.rang).toHaveLength(2); expect(s.rang[1].body).toContain('10:00')
    const { db } = await loadDatabase(s.store)
    expect(db.messages.map(m => [m.kind, m.status, m.by])).toEqual([['reminder', 'sent', 'push'], ['tomorrow', 'sent', 'push'], ['confirm', 'notSent', undefined]])
  })
  test('is not reminded in the evening of something just booked', async () => {
    const s = setup({ now: at('17:30') }), b = await made(s); await on(s, b)
    s.setNow(at('18:00')); await s.api.tick(); expect(s.rang).toEqual([])
  })
  test('reads it in the language of that phone', async () => {
    const s = setup(), b = await made(s); await on(s, b, 'sami', 'he')
    s.setNow(at('18:00')); await s.api.tick(); expect(s.rang[0].body).toMatch(/מחר/); expect(s.rang[0].title).toBe('פיידליין'); expect(s.rang[0].lang).toBe('he')
  })
  test('hears when the shop moves or cancels it, but not about their own changes', async () => {
    const s = setup(), o = await s.owner(), b = await made(s); await on(s, b)
    const { db } = await loadDatabase(s.store), id = db.bookings[0].id
    await s.call('POST', 'my/move', { code: b.code, phone: '0591234567', date: TOMORROW, start: 660 }); expect(s.rang).toEqual([])
    await s.call('POST', 'staff/bookings/' + id, { action: 'move', date: TOMORROW, start: 720, barberId: 'b1' }, o); expect(s.rang[0].body).toContain('12:00')
    await s.call('POST', 'staff/bookings/' + id, { action: 'cancel' }, o); expect(s.rang[1].body).toMatch(/cancelled/)
  })
  test('hears about every date of a standing appointment and everyone who comes along', async () => {
    const s = setup(), b = await made(s, { guests: [{ name: 'Adam', serviceIds: ['svc1'] }] }); await on(s, b)
    const { db } = await loadDatabase(s.store); expect(db.bookings.map(x => x.push?.length)).toEqual([1, 1])
    s.setNow(at('18:00')); await s.api.tick(); expect(s.rang).toHaveLength(1)
  })
  test('is not told about somebody else who booked with the same phone number', async () => {
    const s = setup(), theirs = await made(s, { name: 'Stranger' }); await on(s, theirs, 'stranger')
    const real = await made(s, { date: TOMORROW, start: 720 }); await on(s, real, 'sami')
    const { db } = await loadDatabase(s.store), id = db.bookings.find(x => x.code === real.code)!.id, o = await s.owner()
    await s.call('POST', 'staff/bookings/' + id, { action: 'cancel' }, o)
    expect(s.rang.filter(r => /cancelled/.test(r.body)).map(r => r.to)).toEqual(['sami'])
  })
  test('gets a text only when no notification arrived', async () => {
    const s = setup({ smsOn: true }), o = await s.owner(), b = await made(s); await on(s, b); s.sent.length = 0
    const { db } = await loadDatabase(s.store), go = (start: number) => s.call('POST', 'staff/bookings/' + db.bookings[0].id, { action: 'move', date: TOMORROW, start, barberId: 'b1' }, o)
    await go(660); expect([s.rang.length, s.sent.length]).toEqual([1, 0])
    s.gone.add('sami'); await go(720); expect([s.rang.length, s.sent.length]).toEqual([1, 1])
    expect(await s.store.list('push/')).toEqual([]) // a phone that is gone is forgotten
  })
  test('can turn it off', async () => {
    const s = setup(), b = await made(s); await on(s, b)
    expect((await s.call('POST', 'push/off', { endpoint: phone('sami').endpoint })).status).toBe(200)
    s.setNow(at('18:00')); await s.api.tick(); expect(s.rang).toEqual([])
  })
  test('gets one straight away on asking, to see that it works', async () => {
    const s = setup(), b = await made(s)
    await s.call('POST', 'push', { sub: phone('sami'), hello: true, tickets: [{ code: b.code, phone: '0591234567' }] }); expect(s.rang).toHaveLength(1)
  })
  test('gets a message the shop writes by hand', async () => {
    const s = setup(), o = await s.owner(), b = await made(s), { db } = await loadDatabase(s.store), write = () => s.call('POST', 'staff/message', { bookingId: db.bookings[0].id, text: 'Hello {name}' }, o)
    expect((await write()).body.sent).toBe(false); await on(s, b)
    expect((await write()).body.sent).toBe(true); expect(s.rang[0].body).toBe('Hello Sami')
  })
})

describe('the line and the waitlist', () => {
  const join = async (s: ReturnType<typeof setup>, name: string, n: number) => { const code = (await s.call('POST', 'queue', { name, phone: '059123456' + n, serviceIds: ['svc1'], barberId: 'any' })).body.code; await s.call('POST', 'push', { sub: phone(name), queue: code }); return code }
  test('says when you are next, and when the chair is ready', async () => {
    const s = setup({ now: at('10:00') }), o = await s.owner(); await join(s, 'a', 1); const b = await join(s, 'b', 2); await join(s, 'c', 3)
    expect(s.rang).toEqual([]) // whoever joins an empty line is looking at the page
    const line = async () => (await s.call('GET', 'staff/state', undefined, o)).body.queue
    const act = async (n: number, action: string) => s.call('POST', 'staff/queue/' + (await line())[n].id, { action, barberId: 'b1' }, o)
    await act(0, 'call'); expect(s.rang.map(r => r.to)).toEqual(['a']); expect(s.rang[0].url).toBe('/queue')
    await act(0, 'seat'); expect(s.rang.map(r => r.to)).toEqual(['a', 'b']); expect(s.rang[1].body).toMatch(/next/)
    await s.call('POST', `queue/${b}/leave`); expect(s.rang.map(r => r.to)).toEqual(['a', 'b', 'c'])
  })
  test('tells the first person waiting for a day when a chair opens', async () => {
    const s = setup(), o = await s.owner()
    await s.call('POST', 'staff/blocks', { barberId: '', date: TOMORROW, start: 0, end: 1440 }, o)
    const w = await s.call('POST', 'waitlist', { name: 'Adam', phone: '0597777777', serviceIds: ['svc1'], barberId: 'any', date: TOMORROW })
    expect((await s.call('POST', 'push', { sub: phone('adam'), wait: w.body.id })).status).toBe(200)
    const block = (await loadDatabase(s.store)).db.blocks[0]
    await s.call('DELETE', 'staff/blocks/' + block.id, undefined, o); expect(s.rang[0]).toMatchObject({ to: 'adam', url: '/book' })
  })
})

describe('the staff', () => {
  test('hear about a new booking, a change and a cancellation made online: the barber it is for, and the owner', async () => {
    const s = setup(), o = await s.owner(), one = await s.barber(o, 'b1'), two = await s.barber(o, 'b2', '882211')
    for (const [token, name] of [[o, 'owner'], [one, 'one'], [two, 'two']]) expect((await s.call('POST', 'staff/push', { sub: phone(name), lang: 'en' }, token)).status).toBe(200)
    const b = (await s.book()).body.booking
    expect(s.rang.map(r => r.to).sort()).toEqual(['one', 'owner']); expect(s.rang[0].body).toContain('Sami'); expect(s.rang[0].body).not.toContain('0591234567'); expect(s.rang[0].url).toBe('/staff')
    s.rang.length = 0; await s.call('POST', 'my/move', { code: b.code, phone: '0591234567', date: TOMORROW, start: 660 }); expect(s.rang).toHaveLength(2)
    s.rang.length = 0; await s.call('POST', 'my/cancel', { code: b.code, phone: '0591234567' }); expect(s.rang).toHaveLength(2)
  })
  test('hear about a wedding request', async () => {
    const s = setup(), o = await s.owner(); await s.call('POST', 'staff/push', { sub: phone('owner'), lang: 'ar' }, o)
    const pack = (await s.call('PUT', 'owner/packages/new', { name: 'Groom', price: 300, minutes: 60, place: 'shop' }, o)).body
    expect((await s.call('POST', 'weddings', { name: 'Adam', phone: '0597777777', packageId: pack.id, date: '2026-03-01', place: 'shop' })).status).toBe(201)
    expect(s.rang).toHaveLength(1); expect(s.rang[0].title).toMatch(/[\u0600-\u06ff]/)
  })
  test('someone who signed out, changed PIN or left hears nothing more', async () => {
    const s = setup(), o = await s.owner(), one = await s.barber(o, 'b1'); await s.call('POST', 'staff/push', { sub: phone('one') }, one)
    await s.barber(o, 'b1', '990011'); await s.book(); expect(s.rang).toEqual([])
    const again = (await s.call('POST', 'auth/login', { who: 'b1', pin: '990011' })).body.token; await s.call('POST', 'staff/push', { sub: phone('one') }, again)
    await s.book({ start: 720 }); expect(s.rang).toHaveLength(1)
    await s.call('POST', 'staff/push/off', { endpoint: phone('one').endpoint }, again); await s.book({ start: 780 }); expect(s.rang).toHaveLength(1)
    expect((await s.call('POST', 'staff/push', { sub: phone('one') })).status).toBe(401)
  })
  test('a phone that changes hands follows whoever signed in last', async () => {
    const s = setup(), o = await s.owner(), two = await s.barber(o, 'b2', '882211')
    await s.call('POST', 'staff/push', { sub: phone('shared') }, o); await s.call('POST', 'staff/push', { sub: phone('shared') }, two)
    await s.book(); expect(s.rang).toEqual([]); await s.book({ barberId: 'b2', start: 720 }); expect(s.rang).toHaveLength(1)
  })
})

test('which phones listen is the server\'s business: no screen is sent it', async () => {
  const s = setup(), o = await s.owner(), b = (await s.book()).body.booking; await s.call('POST', 'staff/push', { sub: phone('owner') }, o)
  await s.call('POST', 'push', { sub: phone('sami'), tickets: [{ code: b.code, phone: '0591234567' }] })
  const { db } = await loadDatabase(s.store), id = db.bookings[0].push![0], own = db.staffPush![0].id; expect(id && own).toBeTruthy()
  for (const r of [await s.call('GET', 'staff/state', undefined, o), await s.call('POST', 'my/find', { code: b.code, phone: '0591234567' }), await s.call('GET', 'config'), await s.call('POST', 'staff/bookings/' + db.bookings[0].id, { action: 'move', date: TOMORROW, start: 720, barberId: 'b1' }, o)]) { expect(r.status).toBe(200); expect(JSON.stringify(r.body)).not.toContain(id); expect(JSON.stringify(r.body)).not.toContain(own) }
})

test('phones nothing points to any more are forgotten at night', async () => {
  const s = setup({ now: at('10:00') }), code = (await s.call('POST', 'queue', { name: 'a', phone: '0591234561', serviceIds: ['svc1'], barberId: 'any' })).body.code
  await s.call('POST', 'push', { sub: phone('a'), queue: code }); const b = (await s.book()).body.booking; await s.call('POST', 'push', { sub: phone('b'), tickets: [{ code: b.code, phone: '0591234567' }] })
  expect(await s.store.list('push/')).toHaveLength(2)
  s.setNow(at('03:05', TOMORROW)); await s.api.tick(); expect(await s.store.list('push/')).toHaveLength(1)
})
