import type { Database, DayHours, Settings } from '../shared/types.ts'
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
    shopName: 'Fadeline', shopNameAr: 'فيدلاين', about: '', aboutAr: '',
    phone: '', whatsapp: '', instagram: '', address: '', addressAr: '', mapsUrl: '',
    currency: '₪', timezone: 'Asia/Jerusalem', countryCode: '972', hours: week(540, 1260),
    slotMinutes: 15, leadMinutes: 30, daysAhead: 30, cancelHours: 2, maxActivePerPhone: 3,
    queueOn: true, loyaltyEvery: 10, remindHours: 2, autoConfirm: true, bookingUrl: '',
    templates: {
      confirm: '{shop}: {name}, your chair is booked for {date} at {time} with {barber}. Code {code}. Change or cancel: {link}',
      reminder: '{shop}: {name}, see you {date} at {time} with {barber}. Need to change it? {link}',
      cancelled: '{shop}: {name}, your booking on {date} at {time} is cancelled. Book again: {link}',
      moved: '{shop}: {name}, your booking is now {date} at {time} with {barber}. Code {code}.',
      waitlist: '{shop}: {name}, a chair just opened on {date}. First to book gets it: {link}',
      queue: '{shop}: {name}, your chair is ready. Come on in.',
      broadcast: 'Hello {name}. See you {date} at {time}. {shop}',
    },
    templatesAr: {
      confirm: '{shop}: {name}، تم حجز كرسيك يوم {date} الساعة {time} عند {barber}. الرمز {code}. للتعديل أو الإلغاء: {link}',
      reminder: '{shop}: {name}، موعدك يوم {date} الساعة {time} عند {barber}. للتعديل: {link}',
      cancelled: '{shop}: {name}، أُلغي حجزك يوم {date} الساعة {time}. للحجز من جديد: {link}',
      moved: '{shop}: {name}، أصبح موعدك يوم {date} الساعة {time} عند {barber}. الرمز {code}.',
      waitlist: '{shop}: {name}، توفر كرسي يوم {date}. الأسبقية لمن يحجز أولاً: {link}',
      queue: '{shop}: {name}، كرسيك جاهز. تفضل.',
      broadcast: 'مرحباً {name}. موعدك يوم {date} الساعة {time}. {shop}',
    },
  }
}

export function freshDatabase(secret: string): Database {
  const barber = (id: string, name: string, nameAr: string, specialty: string, specialtyAr: string) => ({
    id, name, nameAr, specialty, specialtyAr, photo: '', active: true, commission: 50, hours: null, serviceIds: null, pinHash: '', pinVersion: 0,
  })
  const service = (id: string, name: string, nameAr: string, duration: number, price: number) => ({ id, name, nameAr, duration, price, active: true })
  return {
    version: 3, secret, ownerPinHash: '', ownerPinVersion: 0, settings: defaultSettings(),
    services: [
      service('svc1', 'Classic haircut', 'قصة كلاسيكية', 30, 60), service('svc2', 'Skin fade', 'سكين فيد', 45, 80),
      service('svc3', 'Beard trim', 'تحديد لحية', 20, 40), service('svc4', 'Hair and beard', 'شعر ولحية', 60, 110),
    ],
    barbers: [barber('b1', 'Ahmad', 'أحمد', 'Fades', 'فيد'), barber('b2', 'Omar', 'عمر', 'Classic cuts and beards', 'قصات كلاسيكية ولحى')],
    bookings: [], blocks: [], queue: [], waitlist: [], customers: [], reviews: [], messages: [], photos: [],
  }
}

/** Reads the first version's data into the new shape. Its shared PIN (1234 for everyone) is deliberately dropped. */
function importLegacy(old: any, secret: string): Database {
  const db = freshDatabase(secret), s = db.settings, now = new Date().toISOString()
  if (old.settings?.shopName && old.settings.shopName !== 'BOOK A BARBER') s.shopName = s.shopNameAr = old.settings.shopName
  if (old.settings?.open && old.settings?.close) s.hours = week(minutes(old.settings.open), minutes(old.settings.close))
  if (old.settings?.currency) s.currency = old.settings.currency
  if (/^https?:\/\//.test(old.settings?.bookingUrl ?? '')) s.bookingUrl = old.settings.bookingUrl
  const known = new Map(db.services.map(x => [x.id, x])), team = new Map(db.barbers.map(x => [x.id, x]))
  if (old.services?.length) db.services = old.services.map((x: any) => ({ id: x.id, name: x.name, nameAr: known.get(x.id)?.nameAr ?? x.name, duration: x.duration, price: x.price, active: true }))
  if (old.barbers?.length) db.barbers = old.barbers.map((x: any) => ({
    id: x.id, name: x.name, nameAr: team.get(x.id)?.nameAr ?? x.name, specialty: x.specialty ?? '', specialtyAr: team.get(x.id)?.specialtyAr ?? x.specialty ?? '',
    photo: '', active: x.active !== false, commission: 50, hours: null, serviceIds: null, pinHash: '', pinVersion: 0,
  }))
  for (const b of old.bookings ?? []) {
    const id = normalizePhone(b.phone, s.countryCode) || String(b.phone), service = db.services.find(x => x.id === b.serviceId)
    const start = minutes(b.time), end = minutes(b.endTime)
    db.bookings.push({
      id: b.id, code: b.manageCode, customerId: id, name: b.customerName, phone: b.phone, lang: 'en',
      items: [{ id: b.serviceId, name: b.serviceName, nameAr: service?.nameAr ?? b.serviceName, price: service?.price ?? 0, duration: end - start }],
      barberId: b.barberId, date: b.date, start, end, price: service?.price ?? 0, status: b.status === 'cancelled' ? 'cancelled' : 'booked',
      source: 'online', note: '', createdAt: b.createdAt ?? now, reminded: false, reviewed: false, cancelledBy: '', payment: null,
    })
    if (!db.customers.some(c => c.id === id)) db.customers.push({ id, name: b.customerName, phone: b.phone, note: '', visits: 0, noShows: 0, spent: 0, stamps: 0, firstAt: b.createdAt ?? now, lastAt: '', blocked: false })
  }
  for (const b of old.blocks ?? []) db.blocks.push({ id: b.id, barberId: b.barberId ?? '', date: b.date, start: minutes(b.start), end: minutes(b.end), reason: b.reason ?? '' })
  return db
}

export async function loadDatabase(store: Store): Promise<{ db: Database; etag: string }> {
  for (;;) {
    const found = await store.get<Database>('db')
    if (found) return { db: found.value, etag: found.etag }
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
