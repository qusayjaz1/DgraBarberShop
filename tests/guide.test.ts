import { describe, expect, test } from 'vitest'
import { inOwn } from '../shared/guide.ts'
import { setup } from './helpers.ts'

const guide = async (s: ReturnType<typeof setup>, token: string) => (await s.call('GET', 'staff/state', undefined, token)).body.guide

describe('what a new shop still has to fill in', () => {
  test('starts with nothing done, and names the example barbers', async () => {
    const s = setup(), o = await s.owner()
    expect(await guide(s, o)).toEqual({ done: [], examples: ['b1', 'b2'] })
  })
  test('is for the owner only', async () => {
    const s = setup(), o = await s.owner(), b = await s.barber(o)
    expect(await guide(s, b)).toBeNull()
    expect((await s.call('PUT', 'owner/guide', { step: 'hours' }, b)).status).toBe(403)
    expect(JSON.stringify((await s.call('GET', 'config')).body)).not.toContain('"guide"')
  })
  test('contact needs a phone and a place', async () => {
    const s = setup(), o = await s.owner()
    await s.call('PUT', 'owner/settings', { phone: '0591234567' }, o)
    expect((await guide(s, o)).done).toEqual([])
    await s.call('PUT', 'owner/settings', { addressHe: 'הרחוב הראשי 1' }, o)
    expect((await guide(s, o)).done).toEqual(['contact'])
  })
  test('hours and services are done once changed, or once the owner says the examples are right', async () => {
    const s = setup(), o = await s.owner(), hours = Array.from({ length: 7 }, (_, k) => ({ open: 600, close: 1200, closed: k === 0 }))
    await s.call('PUT', 'staff/schedule', { shop: true, hours }, o)
    await s.call('PUT', 'owner/services/svc1', { price: 70 }, o)
    expect((await guide(s, o)).done).toEqual(['hours', 'services'])
    const z = setup(), p = await z.owner()
    for (const step of ['hours', 'services', 'services']) expect((await z.call('PUT', 'owner/guide', { step }, p)).status).toBe(200)
    expect((await guide(z, p)).done).toEqual(['hours', 'services'])
  })
  test('saying so does not finish what is really missing', async () => {
    const s = setup(), o = await s.owner()
    for (const step of ['contact', 'team', 'nonsense']) expect((await s.call('PUT', 'owner/guide', { step }, o)).status).toBe(400)
    expect((await guide(s, o)).done).toEqual([])
  })
})

describe('the example barbers', () => {
  test('one is removed, the other becomes somebody real by a new name', async () => {
    const s = setup(), o = await s.owner()
    await s.call('PUT', 'owner/barbers/b1', { name: 'Rami' }, o)
    expect((await guide(s, o)).examples).toEqual(['b2'])
    await s.call('DELETE', 'owner/barbers/b2', undefined, o)
    expect(await guide(s, o)).toEqual({ done: ['team'], examples: [] })
  })
  test('someone really called Omar stays when the owner says so, or gives them a PIN', async () => {
    const s = setup(), o = await s.owner()
    await s.call('PUT', 'owner/guide', { barberId: 'b2' }, o)
    expect((await guide(s, o)).examples).toEqual(['b1'])
    await s.barber(o)
    expect((await guide(s, o)).done).toEqual(['team'])
    expect((await s.call('PUT', 'owner/guide', { barberId: 'nobody' }, o)).status).toBe(400)
  })
  test('a hidden one is no longer in the way, but a shop with nobody is not done', async () => {
    const s = setup(), o = await s.owner()
    await s.call('PUT', 'owner/barbers/b1', { active: false }, o)
    expect((await guide(s, o)).examples).toEqual(['b2'])
    await s.call('PUT', 'owner/barbers/b2', { active: false }, o)
    expect(await guide(s, o)).toEqual({ done: [], examples: [] })
  })
})

test('the guide goes away when everything is done, and comes back if the phone is taken out', async () => {
  const s = setup(), o = await s.owner()
  await s.call('PUT', 'owner/settings', { phone: '0591234567', area: 'Old Town' }, o)
  for (const step of ['hours', 'services', 'share']) await s.call('PUT', 'owner/guide', { step }, o)
  await s.call('DELETE', 'owner/barbers/b2', undefined, o)
  expect((await guide(s, o)).done).toEqual(['contact', 'hours', 'services', 'share'])
  await s.call('PUT', 'owner/guide', { barberId: 'b1' }, o)
  expect(await guide(s, o)).toBeNull()
  await s.call('PUT', 'owner/settings', { phone: '' }, o)
  expect((await guide(s, o)).done).toEqual(['hours', 'services', 'team', 'share'])
})

describe('one field for a text that has three', () => {
  test('an owner who writes Hebrew fills the English too while it is empty', () => {
    expect(inOwn({ address: '', addressAr: '', addressHe: '' }, 'address', 'he', 'א')).toEqual({ address: 'א', addressHe: 'א' })
    expect(inOwn({ address: 'א', addressAr: '', addressHe: 'א' }, 'address', 'he', 'אב')).toEqual({ address: 'אב', addressHe: 'אב' })
  })
  test('a name that is the same in both on purpose is not a copy', () => {
    expect(inOwn({ shopName: 'BOSS', shopNameAr: '', shopNameHe: 'BOSS' }, 'shopName', 'he', 'בוס')).toEqual({ shopNameHe: 'בוס' })
  })
  test('an English text somebody wrote is left alone, the name we ship with is not', () => {
    expect(inOwn({ address: 'Main St', addressAr: '', addressHe: '' }, 'address', 'ar', 'ش')).toEqual({ addressAr: 'ش' })
    expect(inOwn({ shopName: 'Fadeline', shopNameAr: 'فيدلاين', shopNameHe: '' }, 'shopName', 'ar', 'ك', 'Fadeline')).toEqual({ shopName: 'ك', shopNameAr: 'ك' })
    expect(inOwn({ address: 'x', addressAr: '', addressHe: '' }, 'address', 'en', 'y')).toEqual({ address: 'y' })
  })
})
