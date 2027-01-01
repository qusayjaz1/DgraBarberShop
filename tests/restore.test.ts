import { deflateRawSync, inflateRawSync } from 'node:zlib'
import { describe, expect, test } from 'vitest'
import { loadDatabase } from '../server/db.ts'
import { missing, pieces, type Copy, type Kind } from '../shared/restore.ts'
import { readBack, workbook, writeBack } from '../src/lib/sheet.ts'
import { setup, TODAY, TOMORROW } from './helpers.ts'

type S = ReturnType<typeof setup>
const db = async (s: S) => (await loadDatabase(s.store)).db
const copy = async (s: S, o: string): Promise<Copy> => { const c = (await s.call('GET', 'owner/copy', undefined, o)).body; for (const m of c.months) { const x = (await s.call('GET', 'owner/copy/' + m, undefined, o)).body; c.bookings.push(...x.bookings); c.sales.push(...x.sales) } return c }
const none = (): Record<Kind, any[]> => ({ services: [], barbers: [], customers: [], products: [], styles: [], packages: [], giftCards: [], bookings: [], sales: [], expenses: [], closings: [] })
/** What the screen does: compare, pick, send piece by piece. */
const back = async (s: S, o: string, file: Copy, kinds?: Kind[]) => {
  const now = await copy(s, o), gone = missing(file, now, '972'), picked = kinds ? Object.assign(none(), Object.fromEntries(kinds.map(k => [k, gone[k]]))) : gone, sum = { added: 0, taken: 0, other: 0 }
  for (const p of pieces(file, now, '972', picked)) { const r = await s.call('POST', 'owner/restore', p, o); expect(r.status).toBe(200); for (const k of ['added', 'taken', 'other'] as const) sum[k] += r.body[k] }
  return sum
}
const full = async () => {
  const s = setup(), o = await s.owner()
  await s.call('PUT', 'owner/services/new', { name: 'Hot towel', nameHe: 'מגבת חמה', price: 25, duration: 15, pack: { visits: 5, price: 100 } }, o)
  await s.call('PUT', 'owner/products/new', { name: 'Wax', price: 40, cost: 15, stock: 6 }, o); await s.call('PUT', 'owner/styles/new', { name: 'My cut', art: 'quiff' }, o)
  await s.call('PUT', 'owner/packages/new', { name: 'Groom', price: 600 }, o); await s.call('PUT', 'owner/barbers/new', { name: 'Yousef', pin: '665544', commission: 40 }, o)
  await s.call('POST', 'owner/expenses', { date: TODAY, amount: 30, label: 'Towels' }, o)
  const card = (await s.call('POST', 'staff/gifts', { amount: 100, name: 'Sami', phone: '0591234567', method: 'cash' }, o)).body.card
  const b = (await s.call('POST', 'staff/bookings', { name: 'Sami', phone: '0591234567', serviceIds: ['svc1'], barberId: 'b1', date: TODAY, start: 700, note: 'By the window' }, o)).body, id = (b.booking ?? b).id as string
  const d = await db(s); d.bookings[0].status = 'done'; d.bookings[0].payment = { amount: 50, tip: 5, method: 'cash', free: false }; d.customers[0].spent = 50; d.customers[0].visits = 1; d.customers[0].note = 'Likes it short'; await s.store.set('db', d, (await s.store.get('db'))!.etag)
  return { s, o, id, card, file: await copy(s, o) }
}

describe('what the file holds', () => {
  test('the list of services, the team, products, cuts and packages, and nobody’s PIN', async () => {
    const { file, s } = await full(), d = await db(s), text = JSON.stringify(file)
    expect(file.services.at(-1)).toMatchObject({ name: 'Hot towel', pack: { visits: 5, price: 100 } }); expect(file.barbers.at(-1)).toMatchObject({ name: 'Yousef', commission: 40 })
    expect(file.products).toHaveLength(1); expect(file.styles.at(-1)!.name).toBe('My cut'); expect(file.packages).toHaveLength(1)
    for (const x of [d.barbers.at(-1)!.pinHash, d.secret, d.ownerPinHash, d.bookings[0].code]) { expect(x).toBeTruthy(); expect(text).not.toContain(x) }
    expect(text).not.toContain('pinHash')
  })
})
describe('what is missing', () => {
  test('is nothing when nothing is gone, even after changes', async () => {
    const { s, o, file } = await full(); await s.call('PUT', 'owner/services/svc1', { price: 99 }, o)
    expect(Object.values(missing(file, await copy(s, o), '972')).flat()).toEqual([])
  })
  test('is each thing that was deleted, once', async () => {
    const { s, o, file } = await full(), x = file.products[0].id, e = file.expenses[0].id
    await s.call('DELETE', 'owner/products/' + x, undefined, o); await s.call('DELETE', 'owner/expenses/' + e, undefined, o)
    const gone = missing({ ...file, products: [...file.products, ...file.products] }, await copy(s, o), '972')
    expect(gone.products.map(p => p.id)).toEqual([x]); expect(gone.expenses).toHaveLength(1); expect(gone.services).toEqual([])
  })
})
describe('bringing it back', () => {
  test('puts back what was deleted, as it was', async () => {
    const { s, o, file } = await full(), svc = file.services.at(-1)!.id, was = await db(s)
    for (const [kind, id] of [['services', svc], ['products', file.products[0].id], ['styles', file.styles.at(-1)!.id], ['packages', file.packages[0].id], ['barbers', file.barbers.at(-1)!.id], ['expenses', file.expenses[0].id], ['gifts', file.giftCards[0].id]]) expect((await s.call('DELETE', `owner/${kind}/${id}`, undefined, o)).status).toBe(200)
    expect(await back(s, o, file)).toEqual({ added: 7, taken: 0, other: 0 }); const d = await db(s)
    for (const k of ['services', 'products', 'styles', 'packages', 'expenses', 'giftCards'] as const) expect(d[k]).toEqual(was[k])
    const { pinHash: _a, pinVersion: _b, ...y } = d.barbers.at(-1)!, { pinHash: _c, pinVersion: _d, ...z } = was.barbers.at(-1)!; expect(y).toEqual(z); expect(_a).toBe('')
    expect(await back(s, o, file)).toEqual({ added: 0, taken: 0, other: 0 })
  })
  test('never changes what is there now', async () => {
    const { s, o, file } = await full(); await s.call('PUT', 'owner/services/svc1', { price: 99, name: 'New name' }, o); const was = await db(s)
    const r = await s.call('POST', 'owner/restore', { services: file.services, customers: file.customers, bookings: file.bookings, barbers: file.barbers, giftCards: file.giftCards }, o)
    expect(r.body).toEqual({ added: 0, taken: 0, other: 0 }); expect(await db(s)).toEqual(was)
  })
  test('a client comes back with their name on old visits and cards', async () => {
    const { s, o, id, file } = await full(); expect((await s.call('DELETE', 'owner/customers/972591234567', undefined, o)).status).toBe(200)
    expect((await db(s)).bookings.find(b => b.id === id)).toMatchObject({ name: '–', phone: '' })
    expect(missing(file, await copy(s, o), '972').bookings).toEqual([]); await back(s, o, file, ['customers']); const d = await db(s)
    expect(d.customers[0]).toMatchObject({ id: '972591234567', name: 'Sami', note: 'Likes it short', visits: 1, spent: 50 })
    expect(d.bookings.find(b => b.id === id)).toMatchObject({ name: 'Sami', phone: '0591234567', customerId: '972591234567', note: 'By the window', payment: { amount: 50 } }); expect(d.giftCards[0]).toMatchObject({ name: 'Sami', customerId: '972591234567' })
  })
  test('nobody who was deleted comes back with something else', async () => {
    const { s, o, file } = await full(); await s.call('DELETE', 'owner/customers/972591234567', undefined, o)
    await s.call('POST', 'owner/restore', { bookings: file.bookings, giftCards: file.giftCards }, o); const d = await db(s)
    expect(JSON.stringify([d.bookings, d.giftCards, d.customers])).not.toMatch(/Sami|1234567|window/)
  })
  test('a whole shop comes back into an empty one, old months too', async () => {
    const { s, o, file } = await full(), old = { ...file.bookings[0], id: 'old1', date: '2025-03-04' }, sale = { id: 'sale1', date: '2025-02-01', items: [{ ...file.products[0], qty: 2 }], amount: 80, method: 'cash', barberId: '', bookingId: '', createdAt: '' } as any
    const big: Copy = { ...file, bookings: [...file.bookings, old, { ...old, id: 'next', date: TOMORROW, start: 600, end: 630, status: 'booked', payment: null }], sales: [sale] }, t = setup(), p = await t.owner()
    expect(await back(t, p, big)).toMatchObject({ taken: 0, other: 0 }); const d = await db(t), again = await copy(t, p)
    expect(d.customers).toHaveLength(1); expect(d.bookings.map(b => b.id).sort()).toEqual([file.bookings[0].id, 'next'].sort()); expect(d.bookings.every(b => /^[A-Z0-9]{6}$/.test(b.code)) && new Set(d.bookings.map(b => b.code)).size === 2).toBe(true)
    expect((await t.store.get<any[]>('archive/2025-03'))!.value).toMatchObject([{ id: 'old1', customerId: '972591234567' }]); expect((await t.store.get<any[]>('sales/2025-02'))!.value).toMatchObject([{ id: 'sale1', amount: 80 }])
    expect(Object.values(missing(big, again, '972')).flat()).toEqual([]); void s; void o
  })
  test('names old months again too', async () => {
    const { s, o, file } = await full(), old = { ...(await db(s)).bookings[0], id: 'old1', date: '2025-03-04' }; await s.store.set('archive/2025-03', [old], null); const f = await copy(s, o)
    await s.call('DELETE', 'owner/customers/972591234567', undefined, o); expect((await s.store.get<any[]>('archive/2025-03'))!.value[0].name).toBe('–')
    await back(s, o, f, ['customers']); expect((await s.store.get<any[]>('archive/2025-03'))!.value).toMatchObject([{ id: 'old1', name: 'Sami', code: old.code }]); void file
  })
  test('never puts two people in one chair', async () => {
    const { s, o, file } = await full(), b = { ...file.bookings[0], id: 'next', date: TOMORROW, start: 600, end: 630, status: 'booked', payment: null }; await s.book({ phone: '0597654321', name: 'Rami', start: 615 })
    expect((await s.call('POST', 'owner/restore', { bookings: [b] }, o)).body).toEqual({ added: 0, taken: 1, other: 0 })
    expect((await s.call('POST', 'owner/restore', { bookings: [{ ...b, barberId: 'nobody' }] }, o)).body.taken).toBe(1)
    expect((await s.call('POST', 'owner/restore', { bookings: [{ ...b, start: 700, end: 730 }, { ...b, id: 'n2', start: 715, end: 745 }] }, o)).body).toEqual({ added: 1, taken: 1, other: 0 })
  })
  test('a sale that went with an undone visit stays out', async () => {
    const { s, o, id, file } = await full(), d = await db(s); d.bookings[0].payment = null; await s.store.set('db', d, (await s.store.get('db'))!.etag)
    const sale = { id: 'sale1', date: TODAY, items: [{ ...file.products[0], qty: 1 }], amount: 40, method: 'cash', barberId: 'b1', bookingId: id, createdAt: '' }
    expect((await s.call('POST', 'owner/restore', { sales: [sale] }, o)).body).toEqual({ added: 0, taken: 0, other: 1 })
  })
  test('is for the owner only', async () => {
    const { s, o, file } = await full(), b = await s.barber(o)
    expect((await s.call('POST', 'owner/restore', { services: file.services }, b)).status).toBe(403); expect((await s.call('POST', 'owner/restore', {})).status).toBe(401)
  })
  test('a line that makes no sense stays out, and the rest comes in', async () => {
    const { s, o, file } = await full(), svc = { ...file.services[0], id: 'mine' }, was = await db(s)
    const bad = [null, 7, {}, { ...svc, id: '../x' }, { ...svc, id: '__proto__' }, { ...svc, id: 'neg', price: -5 }, { ...svc, id: 'nan', duration: 'long' }, { ...svc, id: 'noname', name: '' }]
    expect((await s.call('POST', 'owner/restore', { services: [...bad, { ...svc, extra: 'x', pinHash: 'y' }] }, o)).body).toEqual({ added: 1, taken: 0, other: bad.length })
    const d = await db(s); expect(d.services.slice(0, -1)).toEqual(was.services); expect(Object.keys(d.services.at(-1)!).sort()).toEqual(['active', 'duration', 'id', 'name', 'nameAr', 'nameHe', 'price'])
    const r = await s.call('POST', 'owner/restore', { bookings: [{ ...file.bookings[0], id: 'b9', date: '2026-13-01' }, { ...file.bookings[0], id: 'b8', end: 1 }, { ...file.bookings[0], id: 'b7', items: 'x' }, { ...file.bookings[0], id: 'b6', payment: { amount: -1 } }], customers: [{ name: 'X', phone: 'abc' }], giftCards: [{ ...file.giftCards[0], id: 'g9' }, { ...file.giftCards[0], id: 'g8', code: 'ABCD2345', balance: 500 }], closings: [{ date: 'x' }], barbers: [{ ...file.barbers[0], id: 'bb', hours: [1] }], sales: {}, secret: 'x' }, o)
    expect(r.body).toEqual({ added: 1, taken: 0, other: 8 }); expect((await db(s)).barbers.at(-1)).toMatchObject({ id: 'bb', hours: null, pinHash: '' }); expect((await db(s)).secret).toBe(was.secret)
    expect((await s.call('POST', 'owner/restore', { services: Array(600).fill(svc) }, o)).status).toBe(413)
  })
  test('a picture that is gone is not shown as broken', async () => {
    const { s, o, file } = await full(), x = { ...file.products[0], id: 'pp', photo: '/api/img/abc123' }
    await s.call('POST', 'owner/restore', { products: [x, { ...x, id: 'pq', photo: 'https://evil.test/a.png' }] }, o)
    expect((await db(s)).products.slice(-2).map(p => p.photo)).toEqual(['', ''])
  })
  test('room for barbers stays what the plan says', async () => {
    const { s, o, file } = await full(); await s.call('POST', 'owner/restore', { barbers: [{ ...file.barbers[0], id: 'bx', active: true }] }, o)
    expect((await db(s)).barbers.at(-1)).toMatchObject({ id: 'bx', active: true })
  })
})

describe('the page the app reads', () => {
  const words = { v: 1 as const, shop: 'DGRA "&" <b>', made: TODAY, countryCode: '972', data: { bookings: Array.from({ length: 900 }, (_, k) => ({ id: 'b' + k, name: 'محمد שלום 😀', note: String(Math.sin(k)) })) } } as any
  const file = async () => workbook([{ name: 'Clients', head: ['Name'], rows: [['Sami']] }, await writeBack(words)])
  /** What a spreadsheet program leaves after saving: squeezed files, and texts kept in one list. */
  const resaved = (f: Uint8Array) => {
    const v = new DataView(f.buffer, f.byteOffset), out: [string, Uint8Array][] = [], texts: string[] = [], end = f.length - 22
    for (let at = v.getUint32(end + 16, true), k = 0; k < v.getUint16(end + 10, true); k++) { const n = v.getUint16(at + 28, true), from = v.getUint32(at + 42, true), d = from + 30 + n, size = v.getUint32(at + 20, true); out.push([new TextDecoder().decode(f.subarray(at + 46, at + 46 + n)), f.slice(d, d + size)]); at += 46 + n }
    const sheets = out.map(([n, d]): [string, Uint8Array] => [n, n.includes('worksheets/') ? new TextEncoder().encode(new TextDecoder().decode(d).replace(/ t="inlineStr"><is><t[^>]*>([^<]*)<\/t><\/is>/g, (_, x) => ` t="s"><v>${texts.push(x) - 1}</v>`)) : d])
    sheets.push(['xl/sharedStrings.xml', new TextEncoder().encode(`<sst>${texts.map(x => `<si><t>${x}</t></si>`).join('')}</sst>`)])
    const parts: Uint8Array[] = [], list: Uint8Array[] = []; let at = 0
    for (const [n, d] of sheets) { const z = deflateRawSync(d), name = new TextEncoder().encode(n), h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46)); h.setUint32(0, 0x04034b50, true); h.setUint16(6, 8, true); h.setUint16(8, 8, true); h.setUint16(26, name.length, true); c.setUint32(0, 0x02014b50, true); c.setUint16(10, 8, true); c.setUint32(20, z.length, true); c.setUint32(24, d.length, true); c.setUint16(28, name.length, true); c.setUint32(42, at, true); parts.push(new Uint8Array(h.buffer), name, z); list.push(new Uint8Array(c.buffer), name); at += 30 + name.length + z.length; expect(inflateRawSync(z).length).toBe(d.length) }
    const size = list.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, sheets.length, true); e.setUint16(10, sheets.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true)
    return new Uint8Array(Buffer.concat([...parts, ...list, new Uint8Array(e.buffer)]))
  }
  test('comes back as it went in', async () => { expect(await readBack(await file())).toEqual(words) })
  test('also after Excel saved the file again', async () => { expect(await readBack(resaved(await file()))).toEqual(words) })
  test('is hidden, in cells a spreadsheet can hold', async () => {
    const text = new TextDecoder().decode(await file()); expect(text).toMatch(/<sheet name="Clients" sheetId="1" r:id/); expect(text).toMatch(/state="hidden"/)
    expect(Math.max(...[...text.matchAll(/<t [^>]*>([^<]*)</g)].map(m => m[1].length))).toBeLessThan(32767)
  })
  test('any other file is refused, not guessed', async () => {
    const f = await file(), cut = f.slice(); cut[new TextDecoder('latin1').decode(f).indexOf('fadeline-copy') + 400] ^= 1
    for (const x of [new Uint8Array(), new TextEncoder().encode('hello'), f.slice(0, 500), workbook([{ name: 'A', head: ['x'], rows: [] }]), cut]) await expect(readBack(x)).rejects.toThrow('copyBad')
  })
})
