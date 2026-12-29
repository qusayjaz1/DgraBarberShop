import { describe, expect, test } from 'vitest'
import type { Database } from '../shared/types.ts'
import { say } from '../shared/lang.ts'
import { formatDate } from '../shared/time.ts'
import { he } from '../src/lib/he.ts'
import { words } from '../src/lib/words.ts'
import { MemoryStore } from '../server/store.ts'
import { freshDatabase, loadDatabase } from '../server/db.ts'
import { setup, TOMORROW } from './helpers.ts'

describe('three languages', () => {
  test('a missing translation falls back to English, never to a blank', () => {
    const x = { name: 'Skin fade', nameAr: 'سكين فيد', nameHe: '' }
    expect([say(x, 'name', 'en'), say(x, 'name', 'ar'), say(x, 'name', 'he')]).toEqual(['Skin fade', 'سكين فيد', 'Skin fade'])
  })
  test('dates read in the right language with the same digits', () => {
    expect(formatDate(TOMORROW, 'he')).toMatch(/רביעי.*7.*ינואר/); expect(formatDate(TOMORROW, 'ar')).toMatch(/7/)
  })
  test('a Hebrew booking gets a Hebrew message with the Hebrew names', async () => {
    const s = setup({ smsOn: true }); await s.book({ lang: 'he' })
    expect(s.sent[0].text).toMatch(/[\u0590-\u05ff]/); expect(s.sent[0].text).toContain('אחמד'); expect(s.sent[0].text).not.toMatch(/[\u0600-\u06ff]/)
  })
  test('an unknown language becomes English', async () => {
    const s = setup({ smsOn: true }); await s.book({ lang: 'xx' })
    expect(s.sent[0].text).toContain('Ahmad')
  })
  test('the owner can save all three names, and a new service starts from the English one', async () => {
    const s = setup(), o = await s.owner()
    const saved = (await s.call('PUT', 'owner/services/new', { name: 'Hot towel', nameHe: 'מגבת חמה', duration: 20, price: 30 }, o)).body
    expect(saved).toMatchObject({ name: 'Hot towel', nameAr: '', nameHe: 'מגבת חמה' })
    expect((await s.call('PUT', 'owner/settings', { shopNameHe: 'המספרה', addressHe: 'רחוב ראשי' }, o)).body).toMatchObject({ shopNameHe: 'המספרה', addressHe: 'רחוב ראשי' })
  })
  test('data saved by the previous version opens with the new parts filled in', async () => {
    const old: any = freshDatabase('x'.repeat(48))
    old.version = 3
    for (const k of ['styles', 'products', 'sales', 'giftCards', 'expenses']) delete old[k]
    for (const k of ['shopNameHe', 'aboutHe', 'addressHe', 'templatesHe']) delete old.settings[k]
    for (const x of [...old.services, ...old.barbers]) delete x.nameHe
    old.settings.shopName = 'Corner Cuts'; old.services[0].name = 'Boys cut'
    const store = new MemoryStore([['db', JSON.stringify(old)]]), { db } = await loadDatabase(store)
    expect(db.version).toBe(5); expect(db.settings.shopName).toBe('Corner Cuts'); expect(db.settings.templatesHe.confirm).toContain('{code}')
    expect(db.styles.length).toBeGreaterThan(5); expect(db.products).toEqual([]); expect(db.services[0].nameHe).toBe('')
    expect(db.styles.every(x => db.services.some(v => v.id === x.serviceId))).toBe(true)
    const s = setup(); await s.store.set('db', old satisfies Database, null)
    expect((await s.call('GET', 'config')).status).toBe(200); expect((await s.book()).status).toBe(201)
  })
})

test('every text exists in all three languages and keeps its fill-ins', () => {
  const fields = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join()
  for (const [key, [en, ar]] of Object.entries(words)) {
    const hebrew = he[key as keyof typeof words]
    for (const [name, text] of [['ar', ar], ['he', hebrew]] as const) {
      expect(text?.trim(), `${key} in ${name}`).toBeTruthy(); expect(fields(text), `${key} in ${name}`).toBe(fields(en))
    }
    if (/[a-z]{3}/i.test(en) && key !== 'whatsapp') { expect(ar, key).toMatch(/[\u0600-\u06ff]/); expect(hebrew, key).toMatch(/[\u0590-\u05ff]/) }
    for (const text of [en, ar, hebrew]) expect(text, key).not.toMatch(/!|—/)
  }
})

test('counted things read the way people say them', async () => {
  const { textsIn } = await import('../src/lib/i18n.tsx')
  expect([0, 1, 2].map(n => textsIn('en').t('visitsN', { n }))).toEqual(['0 visits', '1 visit', '2 visits'])
  expect([1, 2, 5, 15].map(n => textsIn('ar').t('visitsN', { n }))).toEqual(['زيارة واحدة', 'زيارتان', '5 زيارات', '15 زيارة'])
  expect([1, 2, 5].map(n => textsIn('he').t('visitsN', { n }))).toEqual(['ביקור אחד', '2 ביקורים', '5 ביקורים'])
  expect(textsIn('en').t('loyaltyLeft', { n: 1 })).toBe('1 more visit to a free cut')
  expect(textsIn('en').t('blockAffects', { n: 1 })).toMatch(/^1 booking is/)
})
