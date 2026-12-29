import type {
  Barber, Block, Booking, BookedItem, Customer, CustomerBooking, Database, DayHours, Lang, Loyalty, Message, PayMethod, PublicConfig,
  QueueEntry, QueuePlace, Service, Session, Settings, StaffState, TemplateKey,
} from '../shared/types.ts'
import { addDays, isDate, normalizePhone, shopNow, type Moment } from '../shared/time.ts'
import { barbersFor, busy, daySlots, dayStates, inLine, overlaps, queueSummary, queueWaits } from '../shared/slots.ts'
import { buildReport } from '../shared/report.ts'
import { allowAttempt, hashPin, pinMatches, readToken, signToken } from './auth.ts'
import { check, HttpError, loadDatabase, newId, randomCode, transact } from './db.ts'
import { deliver, fill, fromTemplate, reachable, type Outgoing, type Sms } from './notify.ts'
import type { Store } from './store.ts'

export interface ApiOptions { store: Store; sms: Sms; now?: () => Date; setupCode?: string; inlineImages?: boolean }

const KEEP_DAYS = 120
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } })
const xml = (body: string) => new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`, { headers: { 'content-type': 'text/xml' } })
const escapeXml = (s: string) => s.replace(/[<>&"']/g, c => `&#${c.charCodeAt(0)};`)

const str = (v: unknown, max: number) => typeof v === 'string' ? v.trim().slice(0, max) : ''
const int = (v: unknown, min: number, max: number, fallback: number) => typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback
/** Names go into text messages, so they must not be able to carry a link. */
const plainName = (v: unknown) => str(v, 80).replace(/[\s:/\\@]+|\.(?=\S)/g, ' ').trim().slice(0, 60)
const lang = (v: unknown): Lang => v === 'ar' ? 'ar' : 'en'
const ids = (v: unknown) => Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))].slice(0, 6) : []
const webLink = (v: unknown) => { const s = str(v, 400); return /^https?:\/\//i.test(s) ? s : '' }

function cleanHours(v: unknown): DayHours[] | null {
  if (!Array.isArray(v) || v.length !== 7) return null
  return v.map((h: any) => {
    const open = int(h?.open, 0, 1439, 540), close = int(h?.close, 1, 1440, 1260)
    check(h?.closed || close > open, 400, 'hours')
    return { open, close, closed: !!h?.closed }
  })
}

function applySettings(s: Settings, v: Record<string, unknown>) {
  const texts: [keyof Settings, number][] = [['about', 240], ['aboutAr', 240], ['address', 160], ['addressAr', 160]]
  for (const [k, max] of texts) if (k in v) (s as any)[k] = str(v[k], max)
  if ('shopName' in v) s.shopName = str(v.shopName, 40) || s.shopName
  if ('shopNameAr' in v) s.shopNameAr = str(v.shopNameAr, 40) || s.shopName
  for (const k of ['phone', 'whatsapp'] as const) if (k in v) s[k] = str(v[k], 24).replace(/[^\d+ ()-]/g, '')
  if ('instagram' in v) s.instagram = str(v.instagram, 60).replace(/^.*instagram\.com\//, '').replace(/[^\w.]/g, '')
  for (const k of ['mapsUrl', 'bookingUrl'] as const) if (k in v) s[k] = webLink(v[k]).replace(/\/+$/, '')
  if ('currency' in v) s.currency = str(v.currency, 5) || s.currency
  if ('countryCode' in v) s.countryCode = str(v.countryCode, 5).replace(/\D/g, '') || s.countryCode
  if ('timezone' in v) { try { shopNow(new Date(), str(v.timezone, 60)); s.timezone = str(v.timezone, 60) } catch { check(false, 400, 'timezone') } }
  if ('hours' in v) s.hours = cleanHours(v.hours) ?? s.hours
  const numbers: [keyof Settings, number, number][] = [['slotMinutes', 5, 60], ['leadMinutes', 0, 1440], ['daysAhead', 1, 90], ['cancelHours', 0, 72], ['maxActivePerPhone', 1, 20], ['loyaltyEvery', 0, 50], ['remindHours', 1, 48]]
  for (const [k, min, max] of numbers) if (k in v) (s as any)[k] = int(v[k], min, max, s[k] as number)
  for (const k of ['queueOn', 'autoConfirm'] as const) if (typeof v[k] === 'boolean') s[k] = v[k]
  for (const k of ['templates', 'templatesAr'] as const) {
    const t = v[k]
    if (t && typeof t === 'object') for (const key of Object.keys(s[k]) as TemplateKey[]) if (key in t) s[k][key] = str((t as any)[key], 500) || s[k][key]
  }
}

export function createApi({ store, sms, now: clock = () => new Date(), setupCode, inlineImages }: ApiOptions) {
  const at = (db: Database): Moment => shopNow(clock(), db.settings.timezone)

  /** The public can trigger messages the shop pays for, so those are capped and stay in the shop's own calling area. */
  async function mayText(phone: string, countryCode: string) {
    return reachable(phone, countryCode) && (await allowAttempt(store, 'sms-to', phone, 8, 864e5, clock())).ok && (await allowAttempt(store, 'sms-all', 'shop', 200, 864e5, clock())).ok
  }

  /** Changes data, then sends messages. Nothing goes out for a change that did not save. */
  async function commit<T>(origin: string, change: (db: Database, say: (kind: TemplateKey, to: Parameters<typeof fromTemplate>[2]) => void, raw: (m: Outgoing) => void) => T | Promise<T>, by: 'public' | 'shop' = 'shop'): Promise<T> {
    let out: Outgoing[] = [], countryCode = ''
    const result = await transact(store, db => {
      out = []; countryCode = db.settings.countryCode
      const link = db.settings.bookingUrl || origin
      return change(db, (kind, to) => out.push(fromTemplate(db, kind, to, link + (kind === 'waitlist' ? '/book' : '/my'))), m => out.push(m))
    })
    // The change is saved by now. Trouble with messages must not make it look as if it was not.
    try {
      if (by === 'public' && sms.on) for (const m of out) m.hold = !await mayText(m.customerId, countryCode)
      if (out.length) await record(out, await deliver(sms, out, clock()))
    } catch (e) { console.error('Messages not logged', e) }
    return result
  }
  const record = (out: Outgoing[], log: Message[]) => transact(store, db => {
    db.messages = [...[...log].reverse(), ...db.messages].slice(0, 300)
    const retry = new Set(out.filter((m, i) => m.kind === 'reminder' && log[i].status === 'failed').map(m => m.bookingId))
    for (const b of db.bookings) if (retry.has(b.id) && (b.reminderTries ?? 0) < 3) b.reminded = false
  })

  const limit = async (req: Request, bucket: string, max: number, windowMs: number) => {
    const ip = req.headers.get('x-nf-client-connection-ip') ?? 'local'
    check((await allowAttempt(store, `${bucket}-${clock().toISOString().slice(0, 10)}`, ip, max, windowMs, clock())).ok, 429, 'slowDown')
  }

  // --- pieces shared by several routes -------------------------------------------------------------------------

  function pickItems(db: Database, serviceIds: string[], staff = false): BookedItem[] {
    const items = serviceIds.map(id => db.services.find(s => s.id === id && (s.active || staff)))
    check(items.length && items.every(Boolean), 400, 'service')
    return items.map(s => ({ id: s!.id, name: s!.name, nameAr: s!.nameAr, price: s!.price, duration: s!.duration }))
  }
  function person(db: Database, v: any, phoneRequired = true) {
    const name = plainName(v.name), customerId = normalizePhone(v.phone, db.settings.countryCode)
    check(name, 400, 'name'); check(customerId || (!phoneRequired && !str(v.phone, 24)), 400, 'phone')
    return { name, customerId, phone: customerId ? str(v.phone, 24) : '' }
  }
  function remember(db: Database, p: { name: string; customerId: string; phone: string }): Customer | null {
    if (!p.customerId) return null
    let c = db.customers.find(x => x.id === p.customerId)
    if (!c) db.customers.push(c = { id: p.customerId, name: p.name, phone: p.phone, note: '', visits: 0, noShows: 0, spent: 0, stamps: 0, firstAt: clock().toISOString(), lastAt: '', blocked: false })
    return c
  }
  function newBooking(db: Database, p: { name: string; customerId: string; phone: string }, v: Partial<Booking> & Pick<Booking, 'items' | 'barberId' | 'date' | 'start' | 'source'>): Booking {
    let code = randomCode()
    while (db.bookings.some(b => b.code === code)) code = randomCode()
    const booking: Booking = {
      id: newId(), code, ...p, lang: 'en', note: '', status: 'booked', end: v.start + v.items.reduce((n, i) => n + i.duration, 0),
      price: v.items.reduce((n, i) => n + i.price, 0), createdAt: clock().toISOString(), reminded: false, reviewed: false, cancelledBy: '', payment: null, ...v,
    }
    db.bookings.push(booking)
    return booking
  }
  const loyalty = (db: Database, customerId: string): Loyalty => {
    const every = db.settings.loyaltyEvery, stamps = db.customers.find(c => c.id === customerId)?.stamps ?? 0
    return { every, stamps, free: every > 0 && stamps >= every }
  }
  function customerView(db: Database, b: Booking): CustomerBooking {
    const now = at(db), { code, name, phone, items, barberId, date, start, end, price, status, note, reviewed } = b
    return { booking: { code, name, phone, items, barberId, date, start, end, price, status, note, reviewed }, loyalty: loyalty(db, b.customerId), canChange: b.status === 'booked' && minutesUntil(now, b) >= db.settings.cancelHours * 60 }
  }
  const minutesUntil = (now: Moment, b: Pick<Booking, 'date' | 'start'>) => (Date.parse(b.date) - Date.parse(now.date)) / 60000 + b.start - now.minute
  function findMine(db: Database, v: any) {
    const code = str(v.code, 10).toUpperCase(), customerId = normalizePhone(v.phone, db.settings.countryCode)
    const b = db.bookings.find(x => x.code === code && x.customerId === customerId)
    check(b && customerId, 404, 'notFound')
    return b
  }
  /** After a chair opens up, tell the first person waiting for that day whose cut now fits. */
  function chairOpened(db: Database, date: string, say: (kind: TemplateKey, to: WaitTo) => void) {
    const next = db.waitlist.find(w => w.date === date && w.status === 'waiting' && daySlots(db, { date, serviceIds: w.serviceIds, barberId: w.barberId, now: at(db) }).length)
    if (next) { next.status = 'notified'; say('waitlist', { customerId: normalizePhone(next.phone, db.settings.countryCode), name: next.name, lang: next.lang, date }) }
  }
  type WaitTo = Parameters<typeof fromTemplate>[2]

  /** Resolves "anyone" to the free barber with the fewest bookings that day. */
  function claim(db: Database, q: { date: unknown; start: unknown; serviceIds: string[]; barberId: string; ignoreId?: string; length?: number }) {
    check(isDate(q.date) && typeof q.start === 'number', 400, 'time')
    const slot = daySlots(db, { date: q.date, serviceIds: q.serviceIds, barberId: q.barberId, now: at(db), ignoreId: q.ignoreId, length: q.length }).find(s => s.start === q.start)
    check(slot, 409, 'taken')
    const load = (id: string) => db.bookings.filter(b => b.barberId === id && b.date === q.date && b.status !== 'cancelled').length
    return { date: q.date, start: slot.start, barberId: [...slot.barberIds].sort((a, b) => load(a) - load(b))[0] }
  }

  function nextFree(db: Database, barber: Barber, now: Moment) {
    const shortest = db.services.filter(s => s.active && (!barber.serviceIds || barber.serviceIds.includes(s.id))).sort((a, b) => a.duration - b.duration)[0]
    for (let i = 0; shortest && i <= db.settings.daysAhead; i++) {
      const date = addDays(now.date, i), slot = daySlots(db, { date, serviceIds: [shortest.id], barberId: barber.id, now })[0]
      if (slot) return { date, start: slot.start }
    }
    return null
  }
  const place = (db: Database, e: QueueEntry): QueuePlace => {
    const line = inLine(db, at(db).date), i = line.findIndex(x => x.id === e.id)
    return { code: e.code, status: e.status, ahead: Math.max(0, i), minutes: i < 0 ? 0 : Math.max(0, queueWaits(db, at(db))[i]), name: e.name }
  }

  // --- customers -----------------------------------------------------------------------------------------------

  async function publicRoute(req: Request, path: string, url: URL, body: any): Promise<Response | null> {
    const route = `${req.method} ${path}`
    if (route === 'GET config') {
      const { db } = await loadDatabase(store), now = at(db), { templates: _t, templatesAr: _a, ...settings } = db.settings
      const shown = db.reviews.filter(r => r.status === 'shown')
      return json({
        settings, services: db.services.filter(s => s.active),
        barbers: db.barbers.filter(b => b.active).map(({ id, name, nameAr, specialty, specialtyAr, photo, active, hours, serviceIds }) => ({ id, name, nameAr, specialty, specialtyAr, photo, active, hours, serviceIds })),
        reviews: shown.slice(-12).reverse().map(({ id, name, barberId, rating, text, createdAt }) => ({ id, name, barberId, rating, text, createdAt })),
        rating: { average: shown.length ? Math.round(shown.reduce((n, r) => n + r.rating, 0) / shown.length * 10) / 10 : 0, count: shown.length },
        nextFree: Object.fromEntries(db.barbers.filter(b => b.active).map(b => [b.id, nextFree(db, b, now)])),
        photos: db.photos, queue: queueSummary(db, now), today: now.date, now: now.minute, needsSetup: !db.ownerPinHash, smsOn: sms.on,
      } satisfies PublicConfig)
    }
    if (route === 'GET slots' || route === 'GET days') {
      const { db } = await loadDatabase(store), serviceIds = ids((url.searchParams.get('services') ?? '').split(',')), barberId = url.searchParams.get('barber') ?? 'any', now = at(db), length = int(Number(url.searchParams.get('length')), 0, 720, 0)
      if (path === 'days') return json(dayStates(db, { serviceIds, barberId, now, length }))
      const date = url.searchParams.get('date')
      check(isDate(date), 400, 'time')
      return json(daySlots(db, { date, serviceIds, barberId, now, length }))
    }
    if (route === 'POST bookings') {
      await limit(req, 'write', 40, 3600e3)
      const booking = await commit(url.origin, (db, say) => {
        const p = person(db, body), items = pickItems(db, ids(body.serviceIds)), known = remember(db, p)!
        check(!known.blocked, 403, 'blocked')
        const slot = claim(db, { date: body.date, start: body.start, serviceIds: items.map(i => i.id), barberId: str(body.barberId, 20) || 'any' }), now = at(db)
        check(db.bookings.filter(b => b.customerId === p.customerId && b.status === 'booked' && b.date >= now.date).length < db.settings.maxActivePerPhone, 409, 'tooMany')
        const b = newBooking(db, p, { items, ...slot, source: 'online', note: str(body.note, 200), lang: lang(body.lang) })
        db.waitlist = db.waitlist.filter(w => !(w.date === b.date && normalizePhone(w.phone, db.settings.countryCode) === p.customerId))
        if (db.settings.autoConfirm) say('confirm', b)
        return customerView(db, b)
      }, 'public')
      return json(booking, 201)
    }
    if (route === 'POST my/find') {
      await limit(req, 'find', 80, 900e3)
      const { db } = await loadDatabase(store)
      return json(customerView(db, findMine(db, body)))
    }
    if (route === 'POST my/cancel' || route === 'POST my/move' || route === 'POST my/review') {
      await limit(req, 'find', 80, 900e3)
      return json(await commit(url.origin, (db, say) => {
        const b = findMine(db, body)
        if (path === 'my/review') {
          check(b.status === 'done' && !b.reviewed, 409, 'noReview')
          b.reviewed = true
          db.reviews.push({ id: newId(), bookingId: b.id, name: b.name.split(' ')[0], barberId: b.barberId, rating: int(body.rating, 1, 5, 5), text: str(body.text, 400), createdAt: clock().toISOString(), status: 'pending' })
          return customerView(db, b)
        }
        check(b.status === 'booked', 409, 'notActive'); check(customerView(db, b).canChange, 409, 'tooLate')
        const oldDate = b.date
        if (path === 'my/cancel') { b.status = 'cancelled'; b.cancelledBy = 'customer'; say('cancelled', b) }
        else {
          const length = b.end - b.start, slot = claim(db, { date: body.date, start: body.start, serviceIds: b.items.map(i => i.id), barberId: str(body.barberId, 20) || b.barberId, ignoreId: b.id, length })
          Object.assign(b, slot, { end: slot.start + length, reminded: false, reminderTries: 0 }); say('moved', b)
        }
        chairOpened(db, oldDate, say)
        return customerView(db, b)
      }, 'public'))
    }
    if (route === 'POST waitlist') {
      await limit(req, 'write', 40, 3600e3)
      return json(await transact(store, db => {
        const p = person(db, body), items = pickItems(db, ids(body.serviceIds))
        check(isDate(body.date) && body.date >= at(db).date, 400, 'time')
        db.waitlist = db.waitlist.filter(w => !(w.date === body.date && normalizePhone(w.phone, db.settings.countryCode) === p.customerId))
        db.waitlist.push({ id: newId(), name: p.name, phone: p.phone, lang: lang(body.lang), serviceIds: items.map(i => i.id), barberId: str(body.barberId, 20) || 'any', date: body.date, createdAt: clock().toISOString(), status: 'waiting' })
        return { ok: true }
      }), 201)
    }
    if (route === 'POST queue') {
      await limit(req, 'write', 40, 3600e3)
      return json(await transact(store, db => {
        check(queueSummary(db, at(db)).open, 409, 'queueClosed')
        return place(db, joinQueue(db, body, true))
      }), 201)
    }
    const spot = path.match(/^queue\/([A-Z0-9]{4,10})(\/leave)?$/)
    if (spot && ((req.method === 'GET' && !spot[2]) || (req.method === 'POST' && spot[2]))) {
      const find = (db: Database) => { const e = db.queue.find(x => x.code === spot[1] && x.date === at(db).date); check(e, 404, 'notFound'); return e }
      if (!spot[2]) { const { db } = await loadDatabase(store); return json(place(db, find(db))) }
      return json(await transact(store, db => { const e = find(db); if (e.status === 'waiting' || e.status === 'called') e.status = 'left'; return place(db, e) }))
    }
    const image = path.match(/^img\/([a-z0-9]+)$/)
    if (image && req.method === 'GET') {
      const found = await store.get<{ type: string; data: string }>('img/' + image[1])
      check(found, 404, 'notFound')
      return new Response(Uint8Array.from(atob(found.value.data), c => c.charCodeAt(0)), { headers: { 'content-type': found.value.type, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } })
    }
    return null
  }

  function joinQueue(db: Database, v: any, phoneRequired: boolean): QueueEntry {
    const p = person(db, v, phoneRequired), items = pickItems(db, ids(v.serviceIds)), today = at(db).date
    const known = remember(db, p)
    check(!known?.blocked, 403, 'blocked')
    check(!p.customerId || !inLine(db, today).some(e => normalizePhone(e.phone, db.settings.countryCode) === p.customerId), 409, 'inQueue')
    const barberId = str(v.barberId, 20) || 'any'
    check(barbersFor(db, barberId, items.map(i => i.id)).length, 409, 'service')
    const e: QueueEntry = { id: newId(), code: randomCode(), name: p.name, phone: p.phone, lang: lang(v.lang), serviceIds: items.map(i => i.id), barberId, date: today, joinedAt: clock().toISOString(), status: 'waiting' }
    db.queue.push(e)
    return e
  }

  // --- signing in ----------------------------------------------------------------------------------------------

  async function authRoute(req: Request, path: string, body: any): Promise<Response | null> {
    if (req.method !== 'POST') return null
    if (path === 'auth/setup') {
      await limit(req, 'setup', 10, 900e3)
      check(/^\d{6,12}$/.test(str(body.pin, 20)), 400, 'pinShort'); check(!setupCode || body.setupCode === setupCode, 403, 'setupCode')
      const hash = await hashPin(body.pin)
      return json({ token: await transact(store, db => {
        check(!db.ownerPinHash, 403, 'alreadySetUp')
        db.ownerPinHash = hash; db.ownerPinVersion++
        return signToken(db, 'owner', clock())
      }) })
    }
    if (path === 'auth/login') {
      const who = str(body.who, 20), pin = str(body.pin, 20), ip = req.headers.get('x-nf-client-connection-ip') ?? 'local'
      check(who === 'owner' || (await loadDatabase(store)).db.barbers.some(b => b.id === who), 401, 'wrongPin')
      const mine = await allowAttempt(store, 'login', `${who}|${ip}`, 5, 900e3, clock())
      check(mine.ok, 429, 'locked') // before the shared count, so one device cannot use it up for everyone
      check((await allowAttempt(store, 'login-all', who, 60, 900e3, clock())).ok, 429, 'locked')
      const { db } = await loadDatabase(store), barber = db.barbers.find(b => b.id === who && b.active)
      check(await pinMatches(pin, who === 'owner' ? db.ownerPinHash : barber?.pinHash ?? ''), 401, 'wrongPin')
      await store.delete(mine.key)
      return json({ token: await signToken(db, who, clock()) })
    }
    return null
  }

  // --- barbers and the owner -----------------------------------------------------------------------------------

  async function staffRoute(req: Request, path: string, url: URL, body: any): Promise<Response> {
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer /, ''), first = await loadDatabase(store)
    const session = await readToken(first.db, token, clock())
    check(session, 401, 'signIn')
    const owner = session.role === 'owner', mine = (id: string) => owner || id === session.barberId
    const route = `${req.method} ${path}`
    if (path.startsWith('owner/')) { check(owner, 403, 'ownerOnly'); return ownerRoute(req, path, url, body, token) }

    if (route === 'GET staff/state') return json(state(first.db, session, url.searchParams.get('from')))
    if (route === 'GET staff/report') {
      const from = url.searchParams.get('from'), to = url.searchParams.get('to')
      check(isDate(from) && isDate(to) && from <= to && to <= addDays(from, 370), 400, 'time')
      const list = [...first.db.bookings], start = addDays(from, -(1 + (Date.parse(to) - Date.parse(from)) / 864e5))
      for (const key of await store.list('archive/')) if (key.slice(8) >= start.slice(0, 7) && key.slice(8) <= to.slice(0, 7)) list.push(...(await store.get<Booking[]>(key))!.value)
      return json(buildReport(list.filter(b => mine(b.barberId)), first.db.barbers.filter(b => mine(b.id)), from, to))
    }
    const history = path.match(/^staff\/customers\/([\w-]+)$/)
    if (history && req.method === 'GET') return json(first.db.bookings.filter(b => b.customerId === history[1] && mine(b.barberId)).sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start)))
    if (history && req.method === 'PUT') return json(await transact(store, db => {
      const c = db.customers.find(x => x.id === history[1])
      check(c && (owner || clientsOf(db, session.barberId).has(c.id)), 404, 'notFound')
      if ('note' in body) c.note = str(body.note, 500)
      if (owner && 'name' in body) c.name = str(body.name, 60) || c.name
      if (owner && typeof body.blocked === 'boolean') c.blocked = body.blocked
      return c
    }))

    if (route === 'POST staff/bookings') return json(await commit(url.origin, (db, say) => {
      const p = person(db, body, false), items = pickItems(db, ids(body.serviceIds), true), barberId = owner ? str(body.barberId, 20) : session.barberId
      check(db.barbers.some(b => b.id === barberId && b.active), 400, 'barber'); check(isDate(body.date), 400, 'time')
      const start = int(body.start, 0, 1435, -1), length = items.reduce((n, i) => n + i.duration, 0)
      check(start >= 0, 400, 'time')
      check(!busy(db, barberId, body.date).some(t => overlaps(t, { start, end: start + length })), 409, 'taken')
      remember(db, p)
      const b = newBooking(db, p, { items, barberId, date: body.date, start, source: 'staff', note: str(body.note, 200), lang: lang(body.lang) })
      if (p.customerId && body.notify) say('confirm', b)
      return { booking: b }
    }), 201)

    const one = path.match(/^staff\/bookings\/(\w+)$/)
    if (one && req.method === 'POST') return json(await commit(url.origin, (db, say) => {
      const b = db.bookings.find(x => x.id === one[1] && mine(x.barberId))
      check(b, 404, 'notFound')
      actOnBooking(db, b, body, owner, say)
      return { booking: b }
    }))

    if (route === 'POST staff/blocks') return json(await transact(store, db => {
      check(isDate(body.date), 400, 'time')
      const start = int(body.start, 0, 1439, 0), end = int(body.end, 1, 1440, 1440)
      check(end > start, 400, 'hours')
      const block: Block = { id: newId(), barberId: owner ? str(body.barberId, 20) : session.barberId, date: body.date, start, end, reason: str(body.reason, 60) }
      check(!block.barberId || db.barbers.some(b => b.id === block.barberId), 400, 'barber')
      db.blocks.push(block)
      return { block, affected: db.bookings.filter(b => b.status === 'booked' && b.date === block.date && (!block.barberId || b.barberId === block.barberId) && overlaps(b, block)).length }
    }), 201)
    const block = path.match(/^staff\/blocks\/(\w+)$/)
    if (block && req.method === 'DELETE') return json(await commit(url.origin, (db, say) => {
      const found = db.blocks.find(b => b.id === block[1] && mine(b.barberId))
      check(found, 404, 'notFound')
      db.blocks = db.blocks.filter(b => b !== found); chairOpened(db, found.date, say)
      return { ok: true }
    }))

    if (route === 'POST staff/queue') return json(await transact(store, db => ({ entry: joinQueue(db, owner ? body : { ...body, barberId: body.barberId === 'any' ? 'any' : session.barberId }, false) })), 201)
    const spot = path.match(/^staff\/queue\/(\w+)$/)
    if (spot && req.method === 'POST') return json(await commit(url.origin, (db, say) => {
      const e = inLine(db, at(db).date).find(x => x.id === spot[1])
      check(e, 404, 'notFound')
      const customerId = normalizePhone(e.phone, db.settings.countryCode)
      if (body.action === 'remove') { e.status = 'left'; return { ok: true } }
      if (body.action === 'call') { e.status = 'called'; if (customerId) say('queue', { customerId, name: e.name, lang: e.lang }); return { ok: true } }
      check(body.action === 'seat', 400, 'action')
      const barberId = owner ? str(body.barberId, 20) : session.barberId, now = at(db)
      check(db.barbers.some(b => b.id === barberId && b.active), 400, 'barber')
      check(!db.bookings.some(b => b.barberId === barberId && b.date === now.date && b.status === 'inChair'), 409, 'chairBusy')
      e.status = 'served'
      return { booking: newBooking(db, { name: e.name, phone: e.phone, customerId }, { items: pickItems(db, e.serviceIds, true), barberId, date: now.date, start: now.minute, source: 'queue', status: 'inChair', lang: e.lang }) }
    }))

    if (route === 'POST staff/message') return json(await commit(url.origin, (db, _say, raw) => {
      const b = db.bookings.find(x => x.id === body.bookingId && mine(x.barberId)), c = b ?? (owner ? db.customers.find(x => x.id === body.customerId) : undefined), text = str(body.text, 500)
      check(c, 404, 'notFound'); check(text, 400, 'text')
      const customerId = b ? b.customerId : (c as Customer).id
      check(customerId, 400, 'phone')
      raw({ customerId, name: c.name, kind: 'manual', text: fill(db, text, { ...(b ?? {}), name: c.name, lang: b?.lang ?? 'en' }, db.settings.bookingUrl || url.origin) })
      return { sent: sms.on }
    }))
    throw new HttpError(404, 'notFound')
  }

  function actOnBooking(db: Database, b: Booking, v: any, owner: boolean, say: (kind: TemplateKey, to: WaitTo) => void) {
    const c = db.customers.find(x => x.id === b.customerId), every = db.settings.loyaltyEvery, action = v.action
    if (action === 'note') { b.note = str(v.note, 200); return }
    if (action === 'undo') {
      check(b.status === 'inChair' || b.status === 'done' || b.status === 'noshow', 409, 'notActive')
      if (b.status !== 'inChair') check(!busy(db, b.barberId, b.date, { ignoreId: b.id }).some(t => overlaps(t, b)), 409, 'taken')
      if (b.status === 'done' && c && b.payment) { c.visits--; c.spent -= b.payment.amount; c.stamps = Math.max(0, c.stamps + (b.payment.free ? b.payment.stamps ?? every : -1)) }
      if (b.status === 'noshow' && c) c.noShows--
      b.status = 'booked'; b.payment = null
      return
    }
    if (action === 'start') {
      check(b.status === 'booked', 409, 'notActive')
      check(!db.bookings.some(x => x.barberId === b.barberId && x.date === b.date && x.status === 'inChair'), 409, 'chairBusy')
      b.status = 'inChair'
      return
    }
    check(b.status === 'booked' || b.status === 'inChair', 409, 'notActive')
    if (action === 'finish') {
      const free = !!v.payment?.free, method: PayMethod = ['cash', 'card', 'transfer'].includes(v.payment?.method) ? v.payment.method : 'cash'
      check(!free || (c && every > 0 && c.stamps >= every), 409, 'noFreeCut')
      b.payment = { amount: free ? 0 : int(v.payment?.amount, 0, 100000, b.price), tip: int(v.payment?.tip, 0, 100000, 0), method, free, ...(free ? { stamps: every } : {}) }
      b.status = 'done'
      if (c) { c.visits++; c.spent += b.payment.amount; c.stamps += free ? -every : 1; c.lastAt = b.date }
      return
    }
    check(b.status === 'booked', 409, 'notActive')
    const oldDate = b.date
    if (action === 'noshow') { b.status = 'noshow'; if (c) c.noShows++ }
    else if (action === 'cancel') { b.status = 'cancelled'; b.cancelledBy = 'staff'; if (b.customerId) say('cancelled', b) }
    else if (action === 'move') {
      const barberId = owner ? str(v.barberId, 20) || b.barberId : b.barberId, start = int(v.start, 0, 1435, -1), end = start + b.end - b.start
      check(isDate(v.date) && start >= 0, 400, 'time'); check(db.barbers.some(x => x.id === barberId && x.active), 400, 'barber')
      check(!busy(db, barberId, v.date, { ignoreId: b.id }).some(t => overlaps(t, { start, end })), 409, 'taken')
      Object.assign(b, { barberId, date: v.date, start, end, reminded: false, reminderTries: 0 }); if (b.customerId) say('moved', b)
    } else check(false, 400, 'action')
    chairOpened(db, oldDate, say)
  }

  /** People who booked this barber themselves or sat in their chair. A booking the barber only typed in does not open someone's record. */
  const clientsOf = (db: Database, barberId: string) => new Set(db.bookings.filter(b => b.barberId === barberId && b.customerId && (b.source !== 'staff' || b.status === 'inChair' || b.status === 'done')).map(b => b.customerId))

  function state(db: Database, session: Session, from: string | null): StaffState {
    const now = at(db), owner = session.role === 'owner', since = isDate(from) && from < addDays(now.date, -7) ? from : addDays(now.date, -7)
    const own = db.bookings.filter(b => owner || b.barberId === session.barberId), people = clientsOf(db, session.barberId)
    const barber = ({ pinHash, ...b }: Barber) => ({ ...b, hasPin: !!pinHash })
    return {
      session, settings: db.settings, services: db.services,
      barbers: db.barbers.map(barber).map(b => owner || b.id === session.barberId ? b : { ...b, commission: 0 }),
      bookings: own.filter(b => b.date >= since), blocks: db.blocks.filter(b => b.date >= since && (owner || !b.barberId || b.barberId === session.barberId)),
      queue: inLine(db, now.date), waitlist: db.waitlist.filter(w => w.date >= now.date && (owner || w.barberId === 'any' || w.barberId === session.barberId)),
      customers: owner ? db.customers : db.customers.filter(c => people.has(c.id)).map(c => ({ ...c, spent: 0 })), // takings stay with the owner
      reviews: owner ? db.reviews : db.reviews.filter(r => r.barberId === session.barberId && r.status === 'shown'),
      messages: owner ? db.messages : [], photos: db.photos, today: now.date, now: now.minute, smsOn: sms.on,
    }
  }

  async function ownerRoute(req: Request, path: string, url: URL, body: any, token: string): Promise<Response> {
    const route = `${req.method} ${path}`, one = path.match(/^owner\/(services|barbers|reviews|photos|customers)\/(\w+)$/)
    /** Re-checks the owner inside the write, so a session that was just revoked cannot slip one more change in. */
    const change = <T>(fn: (db: Database) => T | Promise<T>) => transact(store, async db => { check((await readToken(db, token, clock()))?.role === 'owner', 401, 'signIn'); return fn(db) })

    if (route === 'PUT owner/settings') return json(await change(db => { applySettings(db.settings, body); return db.settings }))
    if (route === 'PUT owner/pin') {
      check(/^\d{6,12}$/.test(str(body.pin, 20)), 400, 'pinShort')
      const { db } = await loadDatabase(store)
      check((await allowAttempt(store, 'login', 'change-pin', 5, 900e3, clock())).ok, 429, 'locked'); check(await pinMatches(str(body.current, 20), db.ownerPinHash), 403, 'wrongPin')
      const hash = await hashPin(body.pin)
      return json({ token: await change(d => { d.ownerPinHash = hash; d.ownerPinVersion++; return signToken(d, 'owner', clock()) }) })
    }
    if (route === 'POST owner/broadcast') {
      const text = str(body.text, 500)
      check(isDate(body.date), 400, 'time'); check(text, 400, 'text')
      return json(await commit(url.origin, (db, _say, raw) => {
        const seen = new Set<string>()
        for (const b of db.bookings.filter(x => x.date === body.date && x.status === 'booked' && x.customerId).sort((x, y) => x.start - y.start)) {
          if (seen.has(b.customerId)) continue
          seen.add(b.customerId); raw({ customerId: b.customerId, name: b.name, kind: 'broadcast', text: fill(db, text, b, db.settings.bookingUrl || url.origin) })
        }
        return { count: seen.size, sent: sms.on }
      }))
    }
    if (route === 'POST owner/images') {
      const m = /^data:(image\/(png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(typeof body.data === 'string' ? body.data : '')
      check(m && m[3].length < 1_600_000 && { png: 'iVBORw0KGgo', jpeg: '/9j/', webp: 'UklGR' }[m[2]] && m[3].startsWith({ png: 'iVBORw0KGgo', jpeg: '/9j/', webp: 'UklGR' }[m[2]]!), 400, 'image')
      if (inlineImages) return json({ url: body.data }, 201)
      const id = newId(); await store.set('img/' + id, { type: m[1], data: m[3] }, null)
      return json({ url: '/api/img/' + id }, 201)
    }
    const ownImage = (v: unknown) => { const s = typeof v === 'string' ? v : ''; return /^\/api\/img\/[a-z0-9]+$/.test(s) || (inlineImages && s.startsWith('data:image/')) ? s : '' }
    if (route === 'POST owner/photos') return json(await change(db => {
      const image = ownImage(body.image); check(image, 400, 'image'); check(db.photos.length < 40, 409, 'tooManyPhotos')
      const p = { id: newId(), image, barberId: str(body.barberId, 20), createdAt: clock().toISOString() }; db.photos.unshift(p); return p
    }), 201)
    check(one, 404, 'notFound')
    const [, kind, id] = one

    if (kind === 'services' && req.method === 'PUT') return json(await change(db => {
      let s = db.services.find(x => x.id === id)
      if (!s) { check(id === 'new', 404, 'notFound'); check(str(body.name, 60), 400, 'name'); db.services.push(s = { id: newId(), name: '', nameAr: '', duration: 30, price: 0, active: true } satisfies Service) }
      if ('name' in body) s.name = str(body.name, 60) || s.name
      if ('nameAr' in body || !s.nameAr) s.nameAr = str(body.nameAr, 60) || s.name
      s.duration = int(body.duration, 5, 480, s.duration); s.price = int(body.price, 0, 100000, s.price)
      if (typeof body.active === 'boolean') s.active = body.active
      return s
    }))
    if (kind === 'services' && req.method === 'DELETE') return json(await change(db => { check(db.services.length > 1, 409, 'lastOne'); db.services = db.services.filter(s => s.id !== id); return { ok: true } }))

    if (kind === 'barbers' && req.method === 'PUT') {
      const pin = str(body.pin, 20)
      check(!pin || /^\d{6,12}$/.test(pin), 400, 'pinShort')
      const hash = pin ? await hashPin(pin) : ''
      return json(await change(db => {
        let b = db.barbers.find(x => x.id === id)
        if (!b) { check(id === 'new', 404, 'notFound'); check(str(body.name, 40), 400, 'name'); db.barbers.push(b = { id: newId(), name: '', nameAr: '', specialty: '', specialtyAr: '', photo: '', active: true, commission: 50, hours: null, serviceIds: null, pinHash: '', pinVersion: 0 }) }
        if ('name' in body) b.name = str(body.name, 40) || b.name
        if ('nameAr' in body || !b.nameAr) b.nameAr = str(body.nameAr, 40) || b.name
        for (const k of ['specialty', 'specialtyAr'] as const) if (k in body) b[k] = str(body[k], 60)
        if ('photo' in body) b.photo = ownImage(body.photo)
        b.commission = int(body.commission, 0, 100, b.commission)
        if ('hours' in body) b.hours = cleanHours(body.hours)
        if ('serviceIds' in body) b.serviceIds = Array.isArray(body.serviceIds) ? body.serviceIds.filter((x: unknown) => db.services.some(s => s.id === x)) : null
        if (typeof body.active === 'boolean' && body.active !== b.active) { b.active = body.active; if (!b.active) b.pinVersion++ }
        if (hash) { b.pinHash = hash; b.pinVersion++ }
        const { pinHash, ...safe } = b
        return { ...safe, hasPin: !!pinHash }
      }))
    }
    if (kind === 'barbers' && req.method === 'DELETE') return json(await change(db => { check(!db.bookings.some(b => b.barberId === id), 409, 'hasBookings'); db.barbers = db.barbers.filter(b => b.id !== id); return { ok: true } }))
    if (kind === 'reviews' && req.method === 'PUT') return json(await change(db => { const r = db.reviews.find(x => x.id === id); check(r && ['shown', 'hidden'].includes(body.status), 404, 'notFound'); r.status = body.status; return r }))
    if (kind === 'photos' && req.method === 'DELETE') {
      const gone = await change(db => { const p = db.photos.find(x => x.id === id); check(p, 404, 'notFound'); db.photos = db.photos.filter(x => x !== p); return p })
      if (gone.image.startsWith('/api/img/')) await store.delete(gone.image.slice(5))
      return json({ ok: true })
    }
    if (kind === 'customers' && req.method === 'DELETE') {
      const months = await store.list('archive/'), theirs = new Set<string>()
      const wipe = (list: Booking[]) => { for (const b of list) if (b.customerId === id) { theirs.add(b.id); Object.assign(b, { customerId: '', name: '–', phone: '', note: '' }) } }
      for (const key of months) wipe((await store.get<Booking[]>(key))?.value ?? []) // only to learn which reviews are theirs
      await change(db => {
        check(!db.bookings.some(b => b.customerId === id && (b.status === 'booked' || b.status === 'inChair')), 409, 'hasBookings')
        const same = (x: { phone: string }) => normalizePhone(x.phone, db.settings.countryCode) === id
        wipe(db.bookings)
        db.customers = db.customers.filter(c => c.id !== id); db.messages = db.messages.filter(m => m.to !== id)
        db.waitlist = db.waitlist.filter(w => !same(w)); db.queue = db.queue.filter(e => !same(e))
        for (const r of db.reviews) if (theirs.has(r.bookingId)) r.name = '–'
      })
      for (const key of months) for (let saved = false; !saved;) {
        const found = await store.get<Booking[]>(key)
        if (!found?.value.some(b => b.customerId === id)) break
        wipe(found.value); saved = await store.set(key, found.value, found.etag)
      }
      return json({ ok: true })
    }
    throw new HttpError(404, 'notFound')
  }

  // --- phone line ----------------------------------------------------------------------------------------------

  async function voice(req: Request, url: URL): Promise<Response> {
    const { db } = await loadDatabase(store), form = Object.fromEntries(new URLSearchParams(await req.text())), base = db.settings.bookingUrl || url.origin
    check(req.method === 'POST' && await sms.verify?.(base + url.pathname, form, req.headers.get('x-twilio-signature') ?? ''), 403, 'notAllowed')
    if (url.pathname.endsWith('/voice')) return xml(`<Gather numDigits="1" action="${escapeXml(base)}/twilio/voice-choice" method="POST"><Say>Welcome to ${escapeXml(db.settings.shopName)}. Press 1 and we will text you a link to book.</Say></Gather><Say>Goodbye.</Say>`)
    if (form.Digits !== '1' || !form.From) return xml('<Say>Goodbye.</Say><Hangup/>')
    const caller = normalizePhone(form.From, db.settings.countryCode), ok = await mayText(caller, db.settings.countryCode) && await sms.send('+' + caller, `${db.settings.shopName}: ${base}/book`)
    return xml(`<Say>${ok ? 'The link is on its way. Goodbye.' : 'We could not send the link. Please try again later.'}</Say><Hangup/>`)
  }

  return {
    async fetch(req: Request): Promise<Response> {
      const url = new URL(req.url)
      try {
        if (url.pathname.startsWith('/twilio/')) return await voice(req, url)
        const path = url.pathname.replace(/^\/api\//, '').replace(/\/+$/, '')
        let body: any = {}
        if (req.method !== 'GET' && req.method !== 'DELETE') { const text = await req.text(); check(text.length < 2_000_000, 413, 'tooBig'); try { body = text ? JSON.parse(text) : {} } catch { check(false, 400, 'json') } check(body && typeof body === 'object', 400, 'json') }
        return await authRoute(req, path, body) ?? await publicRoute(req, path, url, body) ?? await staffRoute(req, path, url, body)
      } catch (e) {
        if (e instanceof HttpError) return json({ error: e.message }, e.status)
        console.error(e)
        return json({ error: 'server' }, 500)
      }
    },

    /** Runs every few minutes: reminders, then housekeeping. */
    async tick(origin = '') {
      await commit(origin, (db, say) => {
        const now = at(db)
        for (const b of db.bookings) {
          const left = minutesUntil(now, b)
          if (b.status === 'booked' && !b.reminded && b.customerId && left > 0 && left <= db.settings.remindHours * 60) { b.reminded = true; b.reminderTries = (b.reminderTries ?? 0) + 1; say('reminder', b) }
        }
        db.queue = db.queue.filter(e => e.date === now.date); db.waitlist = db.waitlist.filter(w => w.date >= now.date)
      })
      const { db } = await loadDatabase(store), edge = addDays(at(db).date, -KEEP_DAYS), old = db.bookings.filter(b => b.date < edge)
      for (const month of new Set(old.map(b => b.date.slice(0, 7)))) {
        const key = 'archive/' + month, moving = old.filter(b => b.date.startsWith(month))
        for (let saved = false; !saved;) {
          const found = await store.get<Booking[]>(key), have = found?.value ?? []
          saved = await store.set(key, [...have, ...moving.filter(b => !have.some(h => h.id === b.id))], found?.etag ?? null)
        }
      }
      if (old.length) { const gone = new Set(old.map(b => b.id)); await transact(store, d => { d.bookings = d.bookings.filter(b => !gone.has(b.id)); d.blocks = d.blocks.filter(b => b.date >= edge) }) }
      for (const key of (await store.list('rate/')).slice(0, 60)) {
        const found = await store.get<{ until: number }>(key)
        if (found && found.value.until < clock().getTime()) await store.delete(key)
      }
    },
  }
}
