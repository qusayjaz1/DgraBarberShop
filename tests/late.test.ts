import { describe, expect, test } from 'vitest'
import { loadDatabase } from '../server/db.ts'
import { phone, setup, TODAY, TOMORROW } from './helpers.ts'

type S = ReturnType<typeof setup>
const SAMI = '0591234567', LINA = '0597777777'
const at = (s: S, clock: string) => s.setNow(new Date(`${TODAY}T${clock}:00+02:00`))
const db = async (s: S) => (await loadDatabase(s.store)).db
/** Sami today at 10:00 with the first barber, with notifications on. */
const today = async (over = {}, bell = true) => {
  const s = setup(), o = await s.owner(), code = (await s.book({ date: TODAY, ...over })).body.booking.code as string
  if (bell) await s.call('POST', 'push', { sub: phone('sami'), tickets: [{ code, phone: SAMI }] })
  return { s, o, code, mine: { code, phone: SAMI } }
}
const lina = async (s: S, start: number, bell = true) => {
  const code = (await s.book({ name: 'Lina', phone: LINA, date: TODAY, start })).body.booking.code as string
  if (bell) await s.call('POST', 'push', { sub: phone('lina'), tickets: [{ code, phone: LINA }] })
  return { code, phone: LINA }
}
const say = (s: S, mine: object, minutes: unknown) => s.call('POST', 'my/late', { ...mine, minutes })
const behind = (s: S, token: string, minutes: unknown, barberId = 'b1') => s.call('POST', 'staff/behind', { barberId, minutes }, token)
const rang = (s: S, to: string) => s.rang.filter(r => r.to === to && r.tag !== 'hello')

describe('a client who is late', () => {
  test('tells the chair, and it moves nothing', async () => {
    const { s, o, mine } = await today(); await s.call('POST', 'staff/push', { sub: phone('owner') }, o)
    const r = await say(s, mine, 10)
    expect(r.status).toBe(200); expect(r.body.late).toBe(10)
    const b = (await s.call('GET', 'staff/state', undefined, o)).body.bookings[0]
    expect(b).toMatchObject({ late: 10, start: 600, status: 'booked' })
    expect(rang(s, 'owner').at(-1)!.body).toContain('Sami'); expect(rang(s, 'owner').at(-1)!.body).toContain('10')
    expect(rang(s, 'sami')).toEqual([])
  })
  test('rings once for the same number, and again when it changes', async () => {
    const { s, o, mine } = await today(); await s.call('POST', 'staff/push', { sub: phone('owner') }, o)
    await say(s, mine, 10); await say(s, mine, 10); expect(rang(s, 'owner')).toHaveLength(1)
    await say(s, mine, 15); expect(rang(s, 'owner')).toHaveLength(2)
    expect((await say(s, mine, 0)).body.late).toBe(0); expect(rang(s, 'owner')).toHaveLength(3)
    expect((await db(s)).bookings[0].late).toBeUndefined()
  })
  test('is only for today, near the time, while it is still booked', async () => {
    const { s, o, mine } = await today({ start: 780 })
    expect((await s.call('POST', 'my/find', mine)).body.late).toBeNull() // five hours to go
    expect((await say(s, mine, 10)).status).toBe(409)
    at(s, '10:30'); expect((await s.call('POST', 'my/find', mine)).body.late).toBe(0); expect((await say(s, mine, 10)).status).toBe(200)
    at(s, '13:29'); expect((await say(s, mine, 15)).status).toBe(200)
    at(s, '13:31'); expect((await say(s, mine, 20)).status).toBe(409)
    at(s, '13:10'); await s.call('POST', 'staff/bookings/' + (await db(s)).bookings[0].id, { action: 'start' }, o); expect((await say(s, mine, 5)).status).toBe(409)
    const t = setup(), later = (await t.book({ date: TOMORROW })).body
    expect(later.late).toBeNull(); expect((await say(t, { code: later.booking.code, phone: SAMI }, 5)).status).toBe(409)
  })
  test('takes the numbers on the buttons only, from the person who booked', async () => {
    const { s, mine } = await today()
    for (const n of [1, 25, 600, -5, 'x', null]) expect((await say(s, mine, n)).status).toBe(400)
    expect((await say(s, { ...mine, phone: LINA }, 10)).status).toBe(404)
  })
  test('counts for everyone who comes along', async () => {
    const { s, mine } = await today({ guests: [{ name: 'Adam', serviceIds: ['svc1'] }] })
    await say(s, mine, 15); expect((await db(s)).bookings.map(b => b.late)).toEqual([15, 15])
  })
  test('is forgotten when the visit moves', async () => {
    const { s, o, mine } = await today(); await say(s, mine, 15)
    await s.call('POST', 'staff/bookings/' + (await db(s)).bookings[0].id, { action: 'move', date: TODAY, start: 720, barberId: 'b1' }, o)
    expect((await db(s)).bookings[0].late).toBeUndefined()
  })
})

describe('a chair that runs behind', () => {
  test('tells the next clients, with the time to come', async () => {
    const { s, o, mine } = await today(); await lina(s, 660)
    const r = await behind(s, o, 20)
    expect(r.status).toBe(200); expect(r.body.clients.map((c: any) => [c.name, c.told])).toEqual([['Sami', true], ['Lina', true]])
    expect(rang(s, 'sami').at(-1)!.body).toMatch(/20.*10:00.*10:20/); expect(rang(s, 'lina').at(-1)!.body).toContain('11:20')
    expect((await s.call('POST', 'my/find', mine)).body.behind).toBe(20)
  })
  test('names those without notifications, so the shop can write to them', async () => {
    const { s, o } = await today({}, false), [c] = (await behind(s, o, 15)).body.clients
    expect(c).toMatchObject({ name: 'Sami', told: false, start: 600 }); expect(c.customerId).toMatch(/591234567$/); expect(c.text).toContain('10:15')
    expect((await db(s)).messages).toEqual((await db(s)).messages.filter(m => m.kind !== 'behind'))
  })
  test('leaves people alone who come much later, or to another chair', async () => {
    const { s, o } = await today(); const far = await lina(s, 900)
    await s.call('PUT', 'owner/barbers/b2', { pin: '991122' }, o)
    expect((await behind(s, o, 20)).body.clients.map((c: any) => c.name)).toEqual(['Sami'])
    expect(rang(s, 'lina')).toEqual([])
    expect((await s.call('POST', 'my/find', far)).body.behind).toBe(20) // it is on their page if they look
    expect((await behind(s, o, 20, 'b2')).body.clients).toEqual([])
  })
  test('says it again only when it changed, and says when it is over', async () => {
    const { s, o, mine } = await today()
    await behind(s, o, 20); await behind(s, o, 20); expect(rang(s, 'sami')).toHaveLength(1)
    await behind(s, o, 30); expect(rang(s, 'sami')).toHaveLength(2)
    await behind(s, o, 0); expect(rang(s, 'sami')).toHaveLength(3); expect(rang(s, 'sami').at(-1)!.body).toContain('10:00'); expect(rang(s, 'sami').at(-1)!.body).not.toContain('30')
    expect((await s.call('POST', 'my/find', mine)).body.behind).toBe(0); expect((await db(s)).barbers[0].behind).toBeUndefined()
    await behind(s, o, 0); expect(rang(s, 'sami')).toHaveLength(3)
  })
  test('is over by itself the next day', async () => {
    const { s, o } = await today(); await behind(s, o, 45)
    const next = (await s.book({ name: 'Lina', phone: LINA, date: TOMORROW, start: 720 })).body
    expect(next.behind).toBe(0); s.setNow(new Date(`${TOMORROW}T09:00:00+02:00`))
    expect((await s.call('POST', 'my/find', { code: next.booking.code, phone: LINA })).body.behind).toBe(0)
  })
  test('is said by the barber for their own chair, by the owner for any', async () => {
    const { s, o } = await today(), b = await s.barber(o, 'b2')
    expect((await behind(s, b, 10, 'b1')).status).toBe(200); expect((await db(s)).barbers.map(x => x.behind?.minutes ?? 0).slice(0, 2)).toEqual([0, 10])
    expect((await behind(s, o, 10, 'nobody')).status).toBe(404); expect((await behind(s, '', 10)).status).toBe(401)
    for (const n of [-5, 200, 7, 'x']) expect((await behind(s, o, n)).status).toBe(400)
  })
  test('stays out of what everybody can read', async () => {
    const { s, o } = await today(); await behind(s, o, 20)
    expect(JSON.stringify((await s.call('GET', 'config')).body.barbers)).not.toContain('behind')
  })
})
