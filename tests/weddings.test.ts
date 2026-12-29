import { describe, expect, test } from 'vitest'
import { quote } from '../shared/weddings.ts'
import { NOW, setup, TODAY } from './helpers.ts'

const DAY = '2026-06-19'
const pack = { name: 'Groom and friends', nameAr: 'العريس وأصحابه', text: 'Cut, beard, hot towel', price: 400, people: 3, extra: 60, minutes: 120, extraMinutes: 20, travel: 100, deposit: 150, place: 'both' }
async function start() {
  const s = setup({ smsOn: true }), owner = await s.owner(), me = await s.barber(owner)
  const id = (await s.call('PUT', 'owner/packages/new', pack, owner)).body.id as string
  const ask = (over: object = {}) => s.call('POST', 'weddings', { name: 'Majd', phone: '0591234567', lang: 'ar', packageId: id, barberId: 'any', date: DAY, ready: 960, place: 'shop', people: 3, ...over })
  const offer = (code: string, over: object = {}, token = owner) => s.call('GET', 'staff/state', undefined, owner).then(r => s.call('POST', 'staff/weddings/' + r.body.weddings.find((w: any) => w.code === code).id, { action: 'offer', price: 400, deposit: 150, start: 780, end: 900, barberIds: ['b1', 'b2'], ...over }, token))
  const find = (code: string, phone = '0591234567') => s.call('POST', 'weddings/find', { code, phone })
  const answer = async (code: string, action: string) => s.call('POST', 'weddings/answer', { code, phone: '0591234567', action, seen: (await find(code)).body.offer })
  const state = async (token = owner) => (await s.call('GET', 'staff/state', undefined, token)).body
  return { ...s, ownerToken: owner, me, id, ask, offer, find, answer, state }
}

describe('what a wedding costs', () => {
  const p = { ...pack, id: 'x', nameAr: '', nameHe: '', textAr: '', textHe: '', active: true, place: 'both' as const }
  test('people beyond the package and coming to you cost extra, and take longer', () => {
    expect(quote(p, { people: 3, place: 'shop' })).toEqual({ price: 400, minutes: 120 })
    expect(quote(p, { people: 1, place: 'shop' })).toEqual({ price: 400, minutes: 120 })
    expect(quote(p, { people: 5, place: 'away' })).toEqual({ price: 620, minutes: 160 })
  })
})

describe('asking', () => {
  test('a groom asks for a day far ahead and gets a code', async () => {
    const s = await start(), r = await s.ask()
    expect(r.status).toBe(201); expect(r.body).toMatchObject({ status: 'new', date: DAY, ready: 960, offer: null, estimate: 400 }); expect(r.body.code).toMatch(/^[A-Z0-9]{6}$/)
    expect((await s.find(r.body.code)).body.name).toBe('Majd'); expect((await s.find(r.body.code, '0590000000')).status).toBe(404)
  })
  test('needs an address when the barber comes to them, and a day that has not passed', async () => {
    const s = await start()
    expect((await s.ask({ place: 'away' })).body.error).toBe('address'); expect((await s.ask({ place: 'away', address: 'Hall 4' })).status).toBe(201)
    expect((await s.ask({ date: '2025-01-01' })).body.error).toBe('time'); expect((await s.ask({ packageId: 'nope' })).body.error).toBe('package'); expect((await s.ask({ people: 99 })).body.people).toBe(30)
  })
  test('a package only offered in the shop cannot be asked for at home', async () => {
    const s = await start(); await s.call('PUT', 'owner/packages/' + s.id, { place: 'shop' }, s.ownerToken)
    expect((await s.ask({ place: 'away', address: 'Home' })).body.error).toBe('package')
  })
  test('three open requests from one phone are enough', async () => {
    const s = await start(); for (let i = 0; i < 3; i++) expect((await s.ask()).status).toBe(201)
    expect((await s.ask()).body.error).toBe('tooMany')
  })
})

describe('the offer', () => {
  test('is sent, seen, accepted, and lands in every barber\'s calendar', async () => {
    const s = await start(), { code } = (await s.ask()).body
    expect((await s.offer(code)).status).toBe(200); expect(s.sent.at(-1)!.text).toContain(code)
    expect((await s.find(code)).body).toMatchObject({ status: 'offered', offer: { price: 400, deposit: 150, start: 780, end: 900 } })
    const yes = await s.answer(code, 'accept')
    expect(yes.body.status).toBe('accepted')
    const st = await s.state(), b = st.bookings.find((x: any) => x.wedding)
    expect(b).toMatchObject({ name: 'Majd', barberId: 'b1', date: DAY, start: 780, end: 900, price: 400, status: 'booked' })
    expect(st.blocks).toMatchObject([{ barberId: 'b2', date: DAY, start: 780, end: 900 }])
  })
  test('cannot be accepted when a chair was taken meanwhile, and nothing is half booked', async () => {
    const s = await start(), { code } = (await s.ask()).body; await s.offer(code)
    await s.call('POST', 'staff/blocks', { barberId: 'b2', date: DAY, start: 800, end: 820 }, s.ownerToken)
    expect((await s.answer(code, 'accept')).body.error).toBe('taken')
    const st = await s.state(); expect(st.bookings).toEqual([]); expect(st.weddings[0].status).toBe('offered')
  })
  test('can be turned down by either side, and is then closed', async () => {
    const s = await start(), a = (await s.ask()).body.code; await s.offer(a)
    expect((await s.answer(a, 'decline')).body.status).toBe('declined'); expect((await s.answer(a, 'accept')).body.error).toBe('notActive')
    const b = (await s.ask()).body.code, id = (await s.state()).weddings.find((w: any) => w.code === b).id
    await s.call('POST', 'staff/weddings/' + id, { action: 'decline' }, s.ownerToken); expect((await s.find(b)).body.status).toBe('declined')
  })
  test('may start before opening time, but must be a real stretch with real barbers', async () => {
    const s = await start(), { code } = (await s.ask()).body
    expect((await s.offer(code, { start: 360, end: 480 })).status).toBe(200)
    expect((await s.offer(code, { start: 480, end: 360 })).body.error).toBe('hours'); expect((await s.offer(code, { barberIds: ['zz'] })).body.error).toBe('barber'); expect((await s.offer(code, { barberIds: [] })).body.error).toBe('barber')
  })
  test('a trial cut is booked with it', async () => {
    const s = await start(), { code } = (await s.ask({ trial: true })).body
    await s.offer(code, { trial: { date: '2026-06-01', start: 600 } }); await s.answer(code, 'accept')
    expect((await s.state()).bookings.map((b: any) => [b.date, b.price])).toEqual(expect.arrayContaining([['2026-06-01', 0], [DAY, 400]]))
  })
})

describe('who may answer', () => {
  test('a wedding barber answers for themselves; others neither see nor answer', async () => {
    const s = await start(), { code } = (await s.ask({ barberId: 'any' })).body
    expect((await s.state(s.me)).weddings).toEqual([]); expect((await s.offer(code, { barberIds: ['b1'] }, s.me)).status).toBe(404)
    await s.call('PUT', 'staff/me', { weddings: true }, s.me)
    expect((await s.state(s.me)).weddings).toHaveLength(1)
    expect((await s.offer(code, { barberIds: ['b2'] }, s.me)).status).toBe(200)
    expect((await s.state()).weddings[0].offer.barberIds).toEqual(['b1'])
  })
  test('a request for one barber stays between them and the owner', async () => {
    const s = await start(); await s.call('PUT', 'staff/me', { weddings: true }, s.me)
    await s.call('PUT', 'owner/barbers/b2', { weddings: true }, s.ownerToken); await s.ask({ barberId: 'b2' })
    expect((await s.state(s.me)).weddings).toEqual([]); expect((await s.state()).weddings).toHaveLength(1)
  })
})

describe('the money and the day', () => {
  const booked = async () => { const s = await start(), { code } = (await s.ask()).body; await s.offer(code); await s.answer(code, 'accept'); const b = (await s.state()).bookings.find((x: any) => x.wedding); return { ...s, code, b, act: (v: object) => s.call('POST', 'staff/bookings/' + b.id, v, s.ownerToken) } }
  test('a deposit is money in the till that day, and is not counted again on the wedding day', async () => {
    const s = await booked()
    await s.act({ action: 'deposit', amount: 150, method: 'cash' }); expect((await s.state()).taken).toBe(150)
    s.setNow(new Date(DAY + 'T07:00:00Z')); const again = (await s.call('POST', 'auth/login', { who: 'owner', pin: '482913' })).body.token
    await s.call('POST', 'staff/bookings/' + s.b.id, { action: 'finish', payment: { amount: 400, tip: 0, method: 'card' } }, again)
    expect((await s.state(again)).taken).toBe(250)
    const r = (await s.call('GET', `staff/report?from=2026-01-01&to=${DAY}`, undefined, again)).body
    expect(r.revenue).toBe(400); expect(r.byMethod).toMatchObject({ cash: 150, card: 250 }); expect(r.kept).toBe(200)
  })
  test('a deposit the shop keeps after a cancellation is still income; one given back is not', async () => {
    const s = await booked(); await s.act({ action: 'deposit', amount: 150, method: 'cash' }); await s.act({ action: 'cancel' })
    expect((await s.find(s.code)).body.status).toBe('cancelled'); expect((await s.state()).blocks).toEqual([])
    const report = async () => (await s.call('GET', `staff/report?from=${TODAY}&to=${DAY}`, undefined, s.ownerToken)).body
    expect((await report()).kept).toBe(150)
    await s.act({ action: 'refund' }); expect((await report()).kept).toBe(0); expect((await s.state()).taken).toBe(0)
  })
  test('moving it moves every barber, or nobody', async () => {
    const s = await booked()
    expect((await s.act({ action: 'move', date: DAY, start: 840 })).status).toBe(200)
    expect((await s.state()).blocks).toMatchObject([{ barberId: 'b2', start: 840, end: 960 }])
    await s.call('POST', 'staff/blocks', { barberId: 'b2', date: '2026-06-20', start: 0, end: 1440 }, s.ownerToken)
    expect((await s.act({ action: 'move', date: '2026-06-20', start: 840 })).body.error).toBe('taken'); expect((await s.state()).bookings.find((b: any) => b.wedding).date).toBe(DAY)
  })
  test('the groom cannot cancel or move it alone at the last minute; the shop talks to them', async () => {
    const s = await booked(), r = await s.call('POST', 'my/find', { code: s.b.code, phone: '0591234567' })
    expect(r.body.canChange).toBe(false); expect((await s.call('POST', 'my/cancel', { code: s.b.code, phone: '0591234567' })).body.error).toBe('tooLate')
  })
})

test('customers see the packages, not the requests', async () => {
  const s = await start(); await s.ask()
  const c = (await s.call('GET', 'config')).body
  expect(c.packages).toMatchObject([{ name: 'Groom and friends', price: 400 }]); expect(JSON.stringify(c)).not.toContain('Majd')
  await s.call('PUT', 'owner/packages/' + s.id, { active: false }, s.ownerToken); expect((await s.call('GET', 'config')).body.packages).toEqual([])
  expect((await s.call('PUT', 'owner/packages/new', pack, s.me)).status).toBe(403); void NOW
})
