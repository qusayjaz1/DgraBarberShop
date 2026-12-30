import type { Barber, Database, DayHours, Settings } from '../shared/types.ts'
import { defaultStyles } from '../shared/cuts.ts'
import { minutes, normalizePhone } from '../shared/time.ts'
import type { Store } from './store.ts'

export class HttpError extends Error {
  status: number
  constructor(status: number, code: string) { super(code); this.status = status }
}
/** Throws a short code; the app turns it into a sentence in the reader's language. */
export function check(ok: unknown, status: number, code: string): asserts ok { if (!ok) throw new HttpError(status, code) }

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const randomCode = (n = 6) => [...crypto.getRandomValues(new Uint8Array(n))].map(b => ALPHABET[b % 32]).join('')
export const newId = () => randomCode(12).toLowerCase()

const week = (open: number, close: number): DayHours[] => Array.from({ length: 7 }, () => ({ open, close, closed: false }))

export function defaultSettings(): Settings {
  return {
    shopName: 'Fadeline', shopNameAr: 'فيدلاين', shopNameHe: 'פיידליין', about: '', aboutAr: '', aboutHe: '',
    phone: '', whatsapp: '', instagram: '', address: '', addressAr: '', addressHe: '', mapsUrl: '',
    currency: '₪', timezone: 'Asia/Jerusalem', countryCode: '972', hours: week(540, 1260), dates: [], area: '', areaAr: '', areaHe: '', lat: null, lng: null,
    slotMinutes: 15, leadMinutes: 30, daysAhead: 30, cancelHours: 2, maxActivePerPhone: 3,
    queueOn: true, loyaltyEvery: 10, remindHours: 2, againWeeks: 4, backWeeks: 4, googleReview: '', depositAsk: 0, depositLink: '', depositHow: '', depositHowAr: '', depositHowHe: '', autoConfirm: true, bookingUrl: '',
    templates: {
      confirm: '{shop}: {name}, your chair is booked for {date} at {time} with {barber}. Code {code}. Change or cancel: {link}',
      reminder: '{shop}: {name}, see you {date} at {time} with {barber}. Need to change it? {link}',
      cancelled: '{shop}: {name}, your booking on {date} at {time} is cancelled. Book again: {link}',
      moved: '{shop}: {name}, your booking is now {date} at {time} with {barber}. Code {code}.',
      waitlist: '{shop}: {name}, a chair just opened on {date}. First to book gets it: {link}',
      queue: '{shop}: {name}, your chair is ready. Come on in.',
      broadcast: 'Hello {name}. See you {date} at {time}. {shop}',
      offer: '{shop}: {name}, our offer for your wedding day on {date} is ready. Code {code}. See it and answer: {link}',
    },
    templatesAr: {
      confirm: '{shop}: {name}، تم حجز كرسيك يوم {date} الساعة {time} عند {barber}. الرمز {code}. للتعديل أو الإلغاء: {link}',
      reminder: '{shop}: {name}، موعدك يوم {date} الساعة {time} عند {barber}. للتعديل: {link}',
      cancelled: '{shop}: {name}، أُلغي حجزك يوم {date} الساعة {time}. للحجز من جديد: {link}',
      moved: '{shop}: {name}، أصبح موعدك يوم {date} الساعة {time} عند {barber}. الرمز {code}.',
      waitlist: '{shop}: {name}، توفر كرسي يوم {date}. الأسبقية لمن يحجز أولاً: {link}',
      queue: '{shop}: {name}، كرسيك جاهز. تفضل.',
      broadcast: 'مرحباً {name}. موعدك يوم {date} الساعة {time}. {shop}',
      offer: '{shop}: {name}، عرضنا ليوم زفافك {date} جاهز. الرمز {code}. للاطلاع والرد: {link}',
    },
    templatesHe: {
      confirm: '{shop}: {name}, התור נקבע ל{date} בשעה {time} אצל {barber}. קוד {code}. לשינוי או ביטול: {link}',
      reminder: '{shop}: {name}, תזכורת לתור ב{date} בשעה {time} אצל {barber}. לשינוי: {link}',
      cancelled: '{shop}: {name}, התור ב{date} בשעה {time} בוטל. לקביעת תור חדש: {link}',
      moved: '{shop}: {name}, התור עודכן ל{date} בשעה {time} אצל {barber}. קוד {code}.',
      waitlist: '{shop}: {name}, התפנה מקום ב{date}. כל הקודם זוכה: {link}',
      queue: '{shop}: {name}, הכיסא מוכן. אפשר להיכנס.',
      broadcast: 'שלום {name}. התור ב{date} בשעה {time}. {shop}',
      offer: '{shop}: {name}, ההצעה שלנו ליום החתונה ב{date} מוכנה. קוד {code}. לצפייה ולתשובה: {link}',
    },
  }
}

/** Someone new on the team: follows the shop's hours and runs their own days. */
export const newBarber = (): Barber => ({
  id: newId(), name: '', nameAr: '', nameHe: '', specialty: '', specialtyAr: '', specialtyHe: '', bio: '', bioAr: '', bioHe: '', photo: '', active: true, commission: 50, hours: null, serviceIds: null,
  dates: [], otherWeek: null, otherFrom: '', gap: 0, paused: false, ownsHours: true, anyHours: false, weddings: false, pinHash: '', pinVersion: 0,
})

export function freshDatabase(secret: string): Database {
  const barber = (id: string, name: string, nameAr: string, nameHe: string, specialty: string, specialtyAr: string, specialtyHe: string) => ({ ...newBarber(), id, name, nameAr, nameHe, specialty, specialtyAr, specialtyHe })
  const service = (id: string, name: string, nameAr: string, nameHe: string, duration: number, price: number) => ({ id, name, nameAr, nameHe, duration, price, active: true })
  return {
    version: 7, secret, ownerPinHash: '', ownerPinVersion: 0, settings: defaultSettings(),
    services: [
      service('svc1', 'Classic haircut', 'قصة كلاسيكية', 'תספורת קלאסית', 30, 60), service('svc2', 'Skin fade', 'سكين فيد', 'סקין פייד', 45, 80),
      service('svc3', 'Beard trim', 'تحديد لحية', 'עיצוב זקן', 20, 40), service('svc4', 'Hair and beard', 'شعر ولحية', 'שיער וזקן', 60, 110),
    ],
    barbers: [barber('b1', 'Ahmad', 'أحمد', 'אחמד', 'Fades', 'فيد', 'פיידים'), barber('b2', 'Omar', 'عمر', 'עומר', 'Classic cuts and beards', 'قصات كلاسيكية ولحى', 'תספורות קלאסיות וזקן')],
    bookings: [], blocks: [], queue: [], waitlist: [], customers: [], reviews: [], messages: [], photos: [],
    styles: defaultStyles(), products: [], sales: [], giftCards: [], expenses: [], packages: [], weddings: [],
  }
}

/** Reads the first version's data into the new shape. Its shared PIN (1234 for everyone) is deliberately dropped. */
function importLegacy(old: any, secret: string): Database {
  const db = freshDatabase(secret), s = db.settings, now = new Date().toISOString()
  if (old.settings?.shopName && old.settings.shopName !== 'BOOK A BARBER') { s.shopName = old.settings.shopName; s.shopNameAr = s.shopNameHe = '' }
  if (old.settings?.open && old.settings?.close) s.hours = week(minutes(old.settings.open), minutes(old.settings.close))
  if (old.settings?.currency) s.currency = old.settings.currency
  if (/^https?:\/\//.test(old.settings?.bookingUrl ?? '')) s.bookingUrl = old.settings.bookingUrl
  const known = new Map(db.services.map(x => [x.id, x])), team = new Map(db.barbers.map(x => [x.id, x]))
  if (old.services?.length) db.services = old.services.map((x: any) => ({ id: x.id, name: x.name, nameAr: known.get(x.id)?.nameAr ?? '', nameHe: known.get(x.id)?.nameHe ?? '', duration: x.duration, price: x.price, active: true }))
  if (old.barbers?.length) db.barbers = old.barbers.map((x: any) => ({
    ...newBarber(), id: x.id, name: x.name, nameAr: team.get(x.id)?.nameAr ?? '', nameHe: team.get(x.id)?.nameHe ?? '',
    specialty: x.specialty ?? '', specialtyAr: team.get(x.id)?.specialtyAr ?? '', specialtyHe: team.get(x.id)?.specialtyHe ?? '',
    active: x.active !== false,
  }))
  for (const b of old.bookings ?? []) {
    const id = normalizePhone(b.phone, s.countryCode) || String(b.phone), service = db.services.find(x => x.id === b.serviceId)
    const start = minutes(b.time), end = minutes(b.endTime)
    db.bookings.push({
      id: b.id, code: b.manageCode, customerId: id, name: b.customerName, phone: b.phone, lang: 'en',
      items: [{ id: b.serviceId, name: b.serviceName, nameAr: service?.nameAr ?? '', nameHe: service?.nameHe ?? '', price: service?.price ?? 0, duration: end - start }],
      barberId: b.barberId, date: b.date, start, end, price: service?.price ?? 0, status: b.status === 'cancelled' ? 'cancelled' : 'booked',
      source: 'online', note: '', createdAt: b.createdAt ?? now, reminded: false, reviewed: false, cancelledBy: '', payment: null, cut: null,
    })
    if (!db.customers.some(c => c.id === id)) db.customers.push({ id, name: b.customerName, phone: b.phone, note: '', visits: 0, noShows: 0, spent: 0, stamps: 0, firstAt: b.createdAt ?? now, lastAt: '', blocked: false })
  }
  for (const b of old.blocks ?? []) db.blocks.push({ id: b.id, barberId: b.barberId ?? '', date: b.date, start: minutes(b.start), end: minutes(b.end), reason: b.reason ?? '' })
  return tidyStyles(db)
}

/** Every picture on the wall must lead to a service that exists. */
export function tidyStyles(db: Database) {
  const fallback = (db.services.find(s => s.active) ?? db.services[0]).id
  for (const x of db.styles) if (!db.services.some(s => s.id === x.serviceId)) x.serviceId = fallback
  return db
}

/** Opens data saved by the previous version: nothing it holds changes, what it never had is added. */
function upgrade(db: Database): Database {
  if (db.version === 7) return db
  const fresh = freshDatabase(''), s = db.settings
  s.shopNameHe ??= s.shopName === fresh.settings.shopName ? fresh.settings.shopNameHe : ''
  db.settings = { ...fresh.settings, ...s }
  for (const k of ['templates', 'templatesAr', 'templatesHe'] as const) db.settings[k] = { ...fresh.settings[k], ...s[k] }
  db.barbers = db.barbers.map(b => ({ ...newBarber(), ...b }))
  for (const [list, known] of [[db.services, fresh.services], [db.barbers, fresh.barbers]] as const) for (const x of list) x.nameHe ??= known.find(k => k.id === x.id && k.name === x.name)?.nameHe ?? ''
  for (const b of db.barbers) b.specialtyHe ??= fresh.barbers.find(k => k.id === b.id && k.specialty === b.specialty)?.specialtyHe ?? ''
  for (const b of db.bookings) b.cut ??= null
  const { styles, products, sales, giftCards, expenses, packages, weddings } = fresh
  return tidyStyles(Object.assign({ styles, products, sales, giftCards, expenses, packages, weddings }, db, { version: 7 as const }))
}

export async function loadDatabase(store: Store): Promise<{ db: Database; etag: string }> {
  for (;;) {
    const found = await store.get<Database>('db')
    if (found) return { db: upgrade(found.value), etag: found.etag }
    if (store.known) throw new HttpError(404, 'noShop')
    const legacy = await store.get<any>('legacy'), secret = randomCode(48)
    await store.set('db', legacy ? importLegacy(legacy.value, secret) : freshDatabase(secret), null)
  }
}

/** Runs `change` on a fresh copy and saves it only if nobody else saved meanwhile; otherwise tries again on their version. */
export async function transact<T>(store: Store, change: (db: Database) => T | Promise<T>): Promise<T> {
  for (let attempt = 0; attempt < 12; attempt++) {
    const { db, etag } = await loadDatabase(store)
    const result = await change(db)
    if (await store.set('db', db, etag)) return result
    await new Promise(r => setTimeout(r, Math.random() * 25 * (attempt + 1)))
  }
  throw new HttpError(503, 'busy')
}
