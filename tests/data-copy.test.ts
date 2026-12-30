import { inflateRawSync } from 'node:zlib'
import { describe, expect, test } from 'vitest'
import { loadDatabase } from '../server/db.ts'
import { workbook } from '../src/lib/sheet.ts'
import { phone, setup, TODAY } from './helpers.ts'

describe('a copy of the shop’s data', () => {
  const full = async () => {
    const s = setup(), o = await s.owner(), b = (await s.book({ note: 'By the window' })).body.booking
    await s.call('POST', 'push', { sub: phone('sami'), tickets: [{ code: b.code, phone: '0591234567' }] })
    await s.call('POST', 'staff/gifts', { amount: 100, name: 'Rami', method: 'cash' }, o); await s.call('POST', 'owner/expenses', { date: TODAY, amount: 30, label: 'Towels' }, o)
    return { s, o, b }
  }
  test('has the clients, bookings, cards and expenses', async () => {
    const { s, o } = await full(), r = await s.call('GET', 'owner/copy', undefined, o)
    expect(r.status).toBe(200)
    expect(r.body.customers[0]).toMatchObject({ name: 'Sami', phone: '0591234567', visits: 0 }); expect(r.body.bookings[0]).toMatchObject({ name: 'Sami', start: 600, note: 'By the window', status: 'booked' })
    expect(r.body.giftCards[0]).toMatchObject({ name: 'Rami', amount: 100, balance: 100 }); expect(r.body.expenses).toHaveLength(1); expect(r.body.months).toEqual([])
  })
  test('is for the owner only', async () => {
    const { s, o } = await full(), b = await s.barber(o)
    for (const path of ['owner/copy', 'owner/copy/2026-01']) { expect((await s.call('GET', path, undefined, b)).status).toBe(403); expect((await s.call('GET', path)).status).toBe(401) }
  })
  test('has nothing that opens a door: no PINs, codes of bookings, phones for notifications or keys', async () => {
    const { s, o, b } = await full(), text = JSON.stringify((await s.call('GET', 'owner/copy', undefined, o)).body), db = (await loadDatabase(s.store)).db
    for (const secret of [b.code, db.secret, db.ownerPinHash, db.bookings[0].push![0]]) { expect(secret).toBeTruthy(); expect(text).not.toContain(secret) }
  })
  test('brings the months that were put away, one at a time', async () => {
    const { s, o } = await full(), found = await s.store.get<any>('db'), old = { ...found!.value.bookings[0], id: 'old1', date: '2025-03-04', push: undefined }
    await s.store.set('archive/2025-03', [old], null); await s.store.set('sales/2025-02', [{ id: 's1', date: '2025-02-01', items: [], amount: 40, method: 'cash', barberId: '', bookingId: '', createdAt: '' }], null)
    expect((await s.call('GET', 'owner/copy', undefined, o)).body.months).toEqual(['2025-02', '2025-03'])
    const m = (await s.call('GET', 'owner/copy/2025-03', undefined, o)).body
    expect(m.bookings).toHaveLength(1); expect(m.bookings[0].date).toBe('2025-03-04'); expect(m.sales).toEqual([]); expect(JSON.stringify(m)).not.toContain(old.code)
    expect((await s.call('GET', 'owner/copy/2025-02', undefined, o)).body.sales).toHaveLength(1)
    expect((await s.call('GET', 'owner/copy/2019-01', undefined, o)).body).toEqual({ bookings: [], sales: [] })
  })
})

/** Reads a zip the way any program does: from the list at its end. */
function unzip(file: Uint8Array) {
  const v = new DataView(file.buffer, file.byteOffset, file.length), text = (a: number, n: number) => new TextDecoder().decode(file.subarray(a, a + n)), end = file.length - 22, out: Record<string, string> = {}
  expect(v.getUint32(end, true)).toBe(0x06054b50)
  for (let at = v.getUint32(end + 16, true), k = 0; k < v.getUint16(end + 10, true); k++) {
    expect(v.getUint32(at, true)).toBe(0x02014b50)
    const how = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), n = v.getUint16(at + 28, true), from = v.getUint32(at + 42, true), data = from + 30 + v.getUint16(from + 26, true) + v.getUint16(from + 28, true), raw = file.slice(data, data + size)
    out[text(at + 46, n)] = new TextDecoder().decode(how ? inflateRawSync(raw) : raw); at += 46 + n + v.getUint16(at + 30, true) + v.getUint16(at + 32, true)
  }
  return out
}
describe('the file itself', () => {
  test('is a workbook with a page for each list', () => {
    const f = unzip(workbook([{ name: 'Clients', head: ['Name', 'Visits'], rows: [['Sami', 3]] }, { name: 'الحجوزات', head: ['التاريخ'], rows: [], rtl: true }]))
    expect(Object.keys(f)).toEqual(expect.arrayContaining(['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml']))
    expect(f['xl/workbook.xml']).toContain('name="Clients"'); expect(f['xl/workbook.xml']).toContain('name="الحجوزات"')
    expect(f['xl/worksheets/sheet1.xml']).toContain('<v>3</v>'); expect(f['xl/worksheets/sheet1.xml']).not.toContain('rightToLeft'); expect(f['xl/worksheets/sheet2.xml']).toContain('rightToLeft="1"')
  })
  test('keeps what people typed as text, never as a formula or as code', () => {
    const x = unzip(workbook([{ name: 'A', head: ['Name'], rows: [['=1+1'], ['<b>&"'], ['bad\u0000\u000b\ufffe'], ['0591234567'], ['']] }]))['xl/worksheets/sheet1.xml']
    expect(x).toContain('=1+1</t>'); expect(x).not.toContain('<f>'); expect(x).toContain('&lt;b&gt;&amp;'); expect(x).toContain('bad</t>'); expect(x).toMatch(/t="inlineStr"[^>]*><is><t[^>]*>0591234567</)
  })
  test('gives pages names a workbook takes', () => {
    const w = unzip(workbook([{ name: 'a/b:c?[d]*' + 'x'.repeat(40), head: [], rows: [] }]))['xl/workbook.xml'], name = /<sheet name="([^"]*)"/.exec(w)![1]
    expect(name.length).toBeLessThanOrEqual(31); expect(name).not.toMatch(/[\\/:?*[\]]/)
  })
})
