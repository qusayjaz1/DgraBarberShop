import { describe, expect, test } from 'vitest'
import { createPlatform } from '../server/platform.ts'
import { MemoryStore } from '../server/store.ts'
import { addMonths, saving, standing } from '../shared/plans.ts'
import { shopNow } from '../shared/time.ts'
import { NOW } from './helpers.ts'

const PRICES = { currency: '₪', trialDays: 30, how: 'Bank transfer', list: [{ id: 'solo', barbers: 1, month: 79, year: 790 }, { id: 'shop', barbers: 5, month: 149, year: 1490 }, { id: 'house', barbers: 0, month: 249, year: 2490 }] }
const today = (d: Date) => shopNow(d, 'Asia/Jerusalem').date

function platform() {
  let now = NOW
  const store = new MemoryStore(), app = createPlatform({ store, sms: { on: false, send: async () => false }, now: () => now })
  const call = async (method: string, path: string, body?: unknown, token = '') => { const r = await app.fetch(new Request('https://fade.test/api/' + path, { method, headers: { 'x-real-ip': '1.1.1.1', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) })); return { status: r.status, body: await r.json() as any } }
  const admin = async () => (await call('POST', 'platform/admin/setup', { pin: '90210555' })).body.token as string
  const join = async (over: object = {}) => (await call('POST', 'platform/join', { name: 'Corner Chair', kind: 'shop', owner: 'Rami', phone: '0591112222', pin: '555123', barber: 'Rami', lang: 'en', ...over })).body as { shop: string; token: string }
  const row = async (admin: string, shop: string) => (await call('GET', 'platform/admin/state', undefined, admin)).body.shops.find((x: any) => x.id === shop)
  return { call, admin, join, row, later: (days: number) => { now = new Date(NOW.getTime() + days * 864e5) } }
}

describe('dates and sums of a plan', () => {
  test('a month later is the same day, or the last one that month has', () => {
    expect(addMonths('2026-01-15', 1)).toBe('2026-02-15'); expect(addMonths('2026-01-31', 1)).toBe('2026-02-28'); expect(addMonths('2026-12-29', 1)).toBe('2027-01-29'); expect(addMonths('2028-02-29', 12)).toBe('2029-02-28')
  })
  test('what a year saves is never less than nothing', () => { expect(saving({ month: 79, year: 790 })).toBe(158); expect(saving({ month: 79, year: 1200 })).toBe(0); expect(saving({ month: 0, year: 0 })).toBe(0) })
  test('a shop is on trial, paid, or due the day after its last day', () => {
    const plan = { id: 'solo' as const, per: 'month' as const, until: '2026-05-10', payments: [] }
    expect(standing(plan, '2026-05-10')).toBe('trial'); expect(standing(plan, '2026-05-11')).toBe('due')
    expect(standing({ ...plan, payments: [{ at: '2026-04-10', amount: 79, per: 'month', from: '2026-04-10' }] }, '2026-05-01')).toBe('paid')
    expect(standing({ ...plan, until: '' }, '2026-05-01')).toBe('waiting')
  })
})

describe('prices', () => {
  test('nobody sees a price before the admin has set one', async () => {
    const p = platform(), open = (await p.call('GET', 'platform/plans')).body
    expect(open.set).toBe(false); expect(open.list.every((x: any) => x.month === 0 && x.year === 0)).toBe(true)
    const admin = await p.admin(), mine = (await p.call('GET', 'platform/admin/state', undefined, admin)).body.plans
    expect(mine.set).toBe(false); expect(mine.list[0].month).toBeGreaterThan(0) // a suggestion, for the admin only
  })
  test('the admin sets them, and only the admin', async () => {
    const p = platform(), admin = await p.admin(), { token } = await p.join()
    expect((await p.call('PUT', 'platform/admin/plans', PRICES)).status).toBe(401); expect((await p.call('PUT', 'platform/admin/plans', PRICES, token)).status).toBe(401)
    expect((await p.call('PUT', 'platform/admin/plans', PRICES, admin)).status).toBe(200)
    const open = (await p.call('GET', 'platform/plans')).body
    expect(open).toMatchObject({ set: true, currency: '₪', trialDays: 30 }); expect(open.list.map((x: any) => x.month)).toEqual([79, 149, 249]); expect(open.how).toBeUndefined()
  })
  test('a price is a whole number of nothing or more', async () => {
    const p = platform(), admin = await p.admin()
    expect((await p.call('PUT', 'platform/admin/plans', { ...PRICES, list: [{ ...PRICES.list[0], month: -5 }, ...PRICES.list.slice(1)] }, admin)).body.error).toBe('amount')
    expect((await p.call('PUT', 'platform/admin/plans', { ...PRICES, list: [{ ...PRICES.list[0], month: 0 }, ...PRICES.list.slice(1)] }, admin)).body.error).toBe('amount')
  })
})

describe('a shop on a plan', () => {
  test('keeps the plan it picked, and its free days start when it is approved', async () => {
    const p = platform(), admin = await p.admin(); await p.call('PUT', 'platform/admin/plans', PRICES, admin)
    const { shop, token } = await p.join({ plan: 'house', per: 'year' })
    expect((await p.row(admin, shop)).plan).toMatchObject({ id: 'house', per: 'year', until: '' })
    p.later(3); await p.call('PUT', 'platform/admin/shops/' + shop, { status: 'live' }, admin)
    const until = today(new Date(NOW.getTime() + 33 * 864e5)); expect((await p.row(admin, shop)).plan.until).toBe(until)
    expect((await p.call('GET', `s/${shop}/staff/state`, undefined, token)).body.plan).toMatchObject({ id: 'house', per: 'year', until, standing: 'trial', price: 2490, how: 'Bank transfer' })
    // Pausing and opening again is no way to a second trial.
    p.later(20); await p.call('PUT', 'platform/admin/shops/' + shop, { status: 'paused' }, admin); await p.call('PUT', 'platform/admin/shops/' + shop, { status: 'live' }, admin)
    expect((await p.row(admin, shop)).plan.until).toBe(until)
  })
  test('gets a fitting plan when it names none', async () => {
    const p = platform(), admin = await p.admin()
    expect((await p.row(admin, (await p.join()).shop)).plan.id).toBe('shop'); expect((await p.row(admin, (await p.join({ name: 'Alone', kind: 'solo', phone: '0592223333', plan: 'nonsense' })).shop)).plan.id).toBe('solo')
  })
  test('a payment adds a month or a year after what is left, and can be taken back', async () => {
    const p = platform(), admin = await p.admin(); await p.call('PUT', 'platform/admin/plans', PRICES, admin)
    const { shop } = await p.join({ plan: 'solo', per: 'month' }); await p.call('PUT', 'platform/admin/shops/' + shop, { status: 'live' }, admin)
    const trial = (await p.row(admin, shop)).plan.until
    await p.call('POST', `platform/admin/shops/${shop}/paid`, {}, admin)
    let plan = (await p.row(admin, shop)).plan; expect(plan.until).toBe(addMonths(trial, 1)); expect(plan.payments).toMatchObject([{ amount: 79, per: 'month', from: trial }])
    await p.call('DELETE', `platform/admin/shops/${shop}/paid`, undefined, admin); plan = (await p.row(admin, shop)).plan; expect(plan.until).toBe(trial); expect(plan.payments).toEqual([])
    // Long overdue: the new month counts from today, not from the past.
    p.later(200); const again = (await p.call('POST', 'platform/admin/login', { pin: '90210555' })).body.token
    await p.call('POST', `platform/admin/shops/${shop}/paid`, {}, again); expect((await p.row(again, shop)).plan.until).toBe(addMonths(today(new Date(NOW.getTime() + 200 * 864e5)), 1))
  })
  test('no payment is recorded before there is a price', async () => {
    const p = platform(), admin = await p.admin(), { shop } = await p.join(); await p.call('PUT', 'platform/admin/shops/' + shop, { status: 'live' }, admin)
    expect((await p.call('POST', `platform/admin/shops/${shop}/paid`, {}, admin)).body.error).toBe('noPrices')
  })
  test('being late never stops the customers: that stays the admin\'s decision', async () => {
    const p = platform(), admin = await p.admin(), { shop } = await p.join(); await p.call('PUT', 'platform/admin/shops/' + shop, { status: 'live' }, admin)
    p.later(60); const token = (await p.call('POST', `s/${shop}/auth/login`, { who: 'owner', pin: '555123' })).body.token
    expect((await p.call('GET', `s/${shop}/staff/state`, undefined, token)).body.plan.standing).toBe('due'); expect((await p.call('GET', `s/${shop}/config`)).body.live).toBe(true)
  })
  test('has room for as many barbers as its plan says', async () => {
    const p = platform(), { shop, token } = await p.join({ plan: 'solo' }), add = (over: object = {}) => p.call('PUT', `s/${shop}/owner/barbers/new`, { name: 'Omar', active: true, ...over }, token)
    expect((await add()).body.error).toBe('planFull'); expect((await add({ active: false })).status).toBe(200) // someone who left takes no place
    expect((await p.call('PUT', `s/${shop}/owner/plan`, { plan: 'shop', per: 'year' }, token)).status).toBe(200)
    expect((await add()).status).toBe(200)
    expect((await p.call('PUT', `s/${shop}/owner/plan`, { plan: 'solo', per: 'year' }, token)).body.error).toBe('planSmall')
  })
  test('only its owner changes it, and the first shop has none', async () => {
    const p = platform(), a = await p.join(), b = await p.join({ name: 'Other', phone: '0592223333' })
    expect((await p.call('PUT', `s/${a.shop}/owner/plan`, { plan: 'house', per: 'month' }, b.token)).status).toBe(401)
    const owner = (await p.call('POST', 'auth/setup', { pin: '482913' })).body.token
    expect((await p.call('GET', 'staff/state', undefined, owner)).body.plan).toBeNull(); expect((await p.call('PUT', 'owner/plan', { plan: 'solo', per: 'month' }, owner)).status).toBe(404)
  })
  test('a barber does not see what the shop pays', async () => {
    const p = platform(), { shop, token } = await p.join(), me = (await p.call('GET', `s/${shop}/staff/state`, undefined, token)).body.barbers[0].id
    await p.call('PUT', `s/${shop}/owner/barbers/${me}`, { pin: '778899' }, token); const mine = (await p.call('POST', `s/${shop}/auth/login`, { who: me, pin: '778899' })).body.token
    expect((await p.call('GET', `s/${shop}/staff/state`, undefined, mine)).body.plan).toBeNull()
  })
})
