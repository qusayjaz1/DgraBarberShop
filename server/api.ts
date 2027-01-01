import type {
  AffectedBooking, Barber, Block, DateHours, Wedding, WeddingView, Offer, Package, Booking, BookedItem, Customer, CustomerBooking, Cut, Database, DayHours, Expense, GiftCard, Lang, Loyalty, Message, Pictures, PayMethod, Product, PublicConfig,
  QueueEntry, QueuePlace, Sale, Service, Session, Settings, StaffState, Style, TemplateKey,
} from '../shared/types.ts'
import type { BehindClient, Closing, CopyBooking, CopyMonth, OwnerPlan, ShopCopy } from '../shared/types.ts'
import { arts, onWall } from '../shared/cuts.ts'
import { langOf } from '../shared/lang.ts'
import { addDays, daysBetween, isDate, LATEST, normalizePhone, shopNow, type Moment } from '../shared/time.ts'
import { blocked, dayFor, barbersFor, busy, daySlots, dayStates, fits, hoursFor, inLine, nextFree, overlaps, queueSummary, queueWaits, workNow } from '../shared/slots.ts'
import { buildReport } from '../shared/report.ts'
import { quote } from '../shared/weddings.ts'
import { allowAttempt, hashPin, pinMatches, readToken, signToken } from './auth.ts'
import { check, defaultSettings, HttpError, loadDatabase, newBarber, newId, randomCode, tidyStyles, transact } from './db.ts'
import { canCheck, guideFor } from './guide.ts'
import { asDone, visitWorth } from '../shared/prices.ts'
import { isVia } from '../shared/via.ts'
import { asksDeposit, BEHIND, behindOn, LATE, maySayLate, SOON } from '../shared/late.ts'
import { changedSince, expectedIn, moneyOf, tillOf, toClose } from '../shared/till.ts'
import { goalOf } from '../shared/goal.ts'
import { KINDS, type Kind, type Restored } from '../shared/restore.ts'
import { atQuiet, movedTo, quietOff, readQuiet, sum } from '../shared/quiet.ts'
import { deliver, fill, fromTemplate, reachable, type Outgoing, type Sms } from './notify.ts'
import { compose, customerTexts, deviceId, readSub, shopTitle, staffTexts, type NoteFacts, type Push, type PushNote, type PushSub, type Ring } from './push.ts'
import type { Store } from './store.ts'

export interface ApiOptions { store: Store; sms: Sms; /** Notifications on people's phones. Without it nobody is offered any. */ push?: Push; now?: () => Date; setupCode?: string; inlineImages?: boolean
  /** Where this shop lives, such as `/s/corner-chair`. Empty for the first shop. */
  base?: string
  /** False while the shop waits for approval or is paused: customers can look, not book. */
  live?: boolean
  /** It starts out with example barbers, so nobody can book it before an owner has set a PIN. */
  needsOwner?: boolean
  /** How many shops can be booked here, so a page knows whether there is a list to go back to. */
  shops?: number
  /** How many texts a day the staff may send, when several shops share one phone account. */
  textsPerDay?: number
  /** What this shop pays for being here, and with it how many barbers it has room for. */
  plan?: OwnerPlan | null
  /** Where counts that go across every shop are kept. */ shared?: Store }

const KEEP_DAYS = 120
/** When people hear about tomorrow. */
const EVENING = 18 * 60
/** When people are asked about their next cut. */
const AGAIN = 17 * 60
/** Pictures of people are kept small, and few. */
const PICTURE = 420_000, CUTS = 8
/** Average stars to one decimal, and how many people gave them. */
export const rated = (list: { rating: number }[]) => ({ average: list.length ? Math.round(list.reduce((n, r) => n + r.rating, 0) / list.length * 10) / 10 : 0, count: list.length })
/** Which phones listen to a booking stays on the server: every answer is made here, so every answer leaves it out. */
const hide = (key: string, value: unknown) => key === 'push' && Array.isArray(value) ? undefined : value
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body, hide), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } })
const xml = (body: string) => new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`, { headers: { 'content-type': 'text/xml' } })
const escapeXml = (s: string) => s.replace(/[<>&"']/g, c => `&#${c.charCodeAt(0)};`)

const str = (v: unknown, max: number) => typeof v === 'string' ? v.trim().slice(0, max) : ''
const int = (v: unknown, min: number, max: number, fallback: number) => typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback
/** Names go into text messages, so they must not be able to carry a link. */
const plainName = (v: unknown) => str(v, 80).replace(/[\s:/\\@]+|\.(?=\S)/g, ' ').trim().slice(0, 60)
const payMethod = (v: unknown): PayMethod => v === 'card' || v === 'transfer' ? v : 'cash'
/** Copies the three language versions of a text. English stays required; the others may be emptied. */
function applyTexts(x: any, v: any, key: string, max: number, required = false) {
  if (key in v) x[key] = str(v[key], max) || (required ? x[key] : '')
  for (const k of [key + 'Ar', key + 'He']) if (k in v) x[k] = str(v[k], max)
}
const ids = (v: unknown) => Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))].slice(0, 12) : []
/** One service for each person who comes, so the same one may come more than once. */
const eachOne = (v: unknown) => (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === 'string' && !!x).slice(0, 48)
const within = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? Math.round(v) : undefined
const webLink = (v: unknown) => { const s = str(v, 400); return /^https?:\/\//i.test(s) ? s : '' }

function cleanHours(v: unknown): DayHours[] | null {
  if (!Array.isArray(v) || v.length !== 7) return null
  return v.map((h: any) => {
    const open = int(h?.open, 0, 1439, 540), close = int(h?.close, 1, LATEST, 1260)
    check(h?.closed || (close > open && close <= open + 1440), 400, 'hours')
    const rest = h?.rest && !h.closed ? { start: int(h.rest.start, 0, LATEST - 1, -1), end: int(h.rest.end, 1, LATEST, -1) } : null
    check(!rest || (rest.start >= open && rest.end <= close && rest.end > rest.start), 400, 'rest')
    return { open, close, closed: !!h?.closed, rest }
  })
}
/** Single dates, one entry each, in order. What has passed is dropped. */
function cleanDates(v: unknown, today: string, shop = false): DateHours[] {
  const list = Array.isArray(v) ? v.slice(0, 200) : []
  for (const d of list) check(isDate(d?.date), 400, 'time')
  const byDate = new Map(list.map(d => [d.date as string, { date: d.date as string, ...cleanHours(Array(7).fill(d))![0], ...(shop && !d.closed && (d.only === 'queue' || d.only === 'bookings') && { only: d.only }), ...(shop && !d.closed && within(d.iftar, 0, 1439) !== undefined && { iftar: within(d.iftar, 0, 1439), ...(d.all === true && { all: true }) }) }]))
  return [...byDate.values()].filter(d => d.date >= today).sort((a, b) => a.date.localeCompare(b.date))
}
/** Thrown to look at what a change would do without saving it. */
class Preview { result: object; constructor(result: object) { this.result = result } }

/** The name the app comes with. Once a shop has its own, ours must not stay behind in the other languages. */
const ours = defaultSettings()
function applySettings(s: Settings, v: Record<string, unknown>) {
  applyTexts(s, v, 'shopName', 40, true); if (s.shopName !== ours.shopName) for (const k of ['shopNameAr', 'shopNameHe'] as const) if (s[k] === ours[k]) s[k] = ''; applyTexts(s, v, 'about', 240); applyTexts(s, v, 'address', 160); applyTexts(s, v, 'area', 40)
  for (const [k, max] of [['lat', 90], ['lng', 180]] as const) if (k in v) s[k] = typeof v[k] === 'number' && Math.abs(v[k]) <= max ? v[k] : null
  for (const k of ['phone', 'whatsapp'] as const) if (k in v) s[k] = str(v[k], 24).replace(/[^\d+ ()-]/g, '')
  if ('instagram' in v) s.instagram = str(v.instagram, 60).replace(/^.*instagram\.com\//, '').replace(/[^\w.]/g, '')
  for (const k of ['mapsUrl', 'bookingUrl'] as const) if (k in v) s[k] = webLink(v[k]).replace(/\/+$/, '')
  if ('googleReview' in v) { const link = str(v.googleReview, 400); check(!link || /^https:\/\/([\w-]+\.)*(google\.(com|co\.[a-z]{2}|com\.[a-z]{2}|[a-z]{2})|g\.page|goo\.gl|g\.co)\//i.test(link), 400, 'googleReview'); s.googleReview = link }
  if ('depositLink' in v) s.depositLink = webLink(v.depositLink)
  applyTexts(s, v, 'depositHow', 200)
  if ('currency' in v) s.currency = str(v.currency, 5) || s.currency
  if ('countryCode' in v) s.countryCode = str(v.countryCode, 5).replace(/\D/g, '') || s.countryCode
  if ('timezone' in v) { try { shopNow(new Date(), str(v.timezone, 60)); s.timezone = str(v.timezone, 60) } catch { check(false, 400, 'timezone') } }
  if ('hours' in v) s.hours = cleanHours(v.hours) ?? s.hours
  const numbers: [keyof Settings, number, number][] = [['slotMinutes', 5, 60], ['leadMinutes', 0, 1440], ['daysAhead', 1, 90], ['cancelHours', 0, 72], ['maxActivePerPhone', 1, 20], ['loyaltyEvery', 0, 50], ['remindHours', 1, 48], ['againWeeks', 0, 12], ['backWeeks', 0, 4], ['depositAsk', 0, 100000], ['depositMissed', 0, 5], ['friendOff', 0, 10000]]
  for (const [k, min, max] of numbers) if (k in v) (s as any)[k] = int(v[k], min, max, (s[k] ?? 0) as number)
  if ('quiet' in v) { const quiet = readQuiet(v.quiet); check(quiet, 400, 'quiet'); s.quiet = quiet }
  // Asking for money without saying how to pay it would only lose the booking.
  check(!s.depositAsk || s.depositHow || s.depositLink, 400, 'depositHow')
  for (const k of ['queueOn', 'autoConfirm'] as const) if (typeof v[k] === 'boolean') s[k] = v[k]
  for (const k of ['templates', 'templatesAr', 'templatesHe'] as const) {
    const t = v[k]
    if (t && typeof t === 'object') for (const key of Object.keys(s[k]) as TemplateKey[]) if (key in t) s[k][key] = str((t as any)[key], 500) || s[k][key]
  }
}

export function createApi({ store, sms, push, now: clock = () => new Date(), setupCode, inlineImages, base = '', live = true, needsOwner = false, shops = 1, textsPerDay, plan = null, shared = store }: ApiOptions) {
  const site = (url: URL) => url.origin + base, pictures = `/api${base}/img/`
  const at = (db: Database): Moment => workNow(db, shopNow(clock(), db.settings.timezone))

  /** The public can trigger messages the shop pays for, so those are capped and stay in the shop's own calling area. */
  async function mayText(phone: string, countryCode: string) {
    return reachable(phone, countryCode) && (await allowAttempt(shared, 'sms-to', phone, 8, 864e5, clock())).ok && (await allowAttempt(store, 'sms-all', 'shop', 200, 864e5, clock())).ok
  }

  /** Changes data, then sends messages. Nothing goes out for a change that did not save. */
  async function commit<T>(origin: string, change: (db: Database, say: (kind: TemplateKey, to: Parameters<typeof fromTemplate>[2]) => void, raw: (m: Outgoing) => void, ring: (what: Ring, f: NoteFacts, barberIds: string[]) => void) => T | Promise<T>, by: 'public' | 'shop' = 'shop'): Promise<T> {
    let out: Outgoing[] = [], rings: { devices: string[]; note: (lang: Lang) => Omit<PushNote, 'lang'> }[] = [], countryCode = '', shopName = (_: Lang) => ''
    const result = await transact(store, db => {
      out = []; rings = []; countryCode = db.settings.countryCode; shopName = lang => shopTitle(db, lang)
      const link = db.settings.bookingUrl || origin
      return change(db, (kind, to) => out.push(fromTemplate(db, kind, to, link + (kind === 'waitlist' ? '/book' : kind === 'offer' ? '/weddings' : '/my'))), m => out.push(m), (what, f, barberIds) => {
        const devices = staffDevices(db, ['owner', ...barberIds])
        if (devices.length) rings.push({ devices, note: lang => ({ title: staffTexts[what].title[lang], body: compose(db, staffTexts[what].body[lang], f, lang), url: base + (what === 'ask' ? '/staff/weddings' : '/staff'), tag: newId() }) })
      })
    })
    // The change is saved by now. Trouble with messages must not make it look as if it was not.
    try {
      if (push) {
        await Promise.all(rings.map(r => toPhones(r.devices, r.note, origin, 864e2)))
        for (let i = 0; i < out.length; i += 5) await Promise.all(out.slice(i, i + 5).map(async m => {
          // Whoever changes their own booking is looking at it.
          if (!m.devices?.length || (by === 'public' && (m.kind === 'confirm' || m.kind === 'cancelled' || m.kind === 'moved'))) return
          m.pushed = await toPhones(m.devices, lang => ({ title: shopName(lang), body: m.note?.(lang) || m.text, url: base + (m.url ?? pageOf[m.kind] ?? '/my'), tag: m.kind === 'next' || m.kind === 'queue' ? 'line' : m.bookingId ?? newId() }), origin, m.ttl ?? 6 * 3600)
        }))
        out = out.filter(m => m.pushed || !pushKinds.includes(m.kind))
      }
      if (by === 'public' && sms.on) for (const m of out) if (!m.pushed) m.hold = !await mayText(m.customerId, countryCode)
      if (by === 'shop' && sms.on && textsPerDay) for (const m of out) if (!m.pushed) m.hold ||= !(await allowAttempt(store, 'sms-staff', 'shop', textsPerDay, 864e5, clock())).ok
      if (out.length) await record(out, await deliver(sms, out, clock()))
    } catch (e) { console.error('Messages not logged', e) }
    return result
  }
  // --- notifications -------------------------------------------------------------------------------------------

  const pageOf: Partial<Record<Message['kind'], string>> = { waitlist: '/book', cancelled: '/book', offer: '/weddings', queue: '/queue', next: '/queue' }
  /** These go to a phone that asked, or nowhere. */
  const pushKinds: Message['kind'][] = ['tomorrow', 'next', 'again', 'back', 'google', 'earlier', 'deposit', 'friend', 'behind', 'ontime']
  interface Device { sub: PushSub; lang: Lang }
  /** True when at least one of these phones took it. A phone that never will again is forgotten. */
  async function toPhones(devices: string[], note: (lang: Lang) => Omit<PushNote, 'lang'>, origin: string, ttl: number) {
    const site = origin.startsWith('https:') ? new URL(origin).origin : ''
    return (await Promise.all([...new Set(devices)].map(async id => {
      const d = (await store.get<Device>('push/' + id))?.value
      if (!d || !push) return false
      const went = await push.send(d.sub, { ...note(d.lang), lang: d.lang }, { origin: site, ttl })
      if (went === 'gone') await store.delete('push/' + id)
      return went === 'sent'
    }))).some(Boolean)
  }
  async function keepDevice(id: string, d: Device) {
    for (;;) {
      const found = await store.get<Device>('push/' + id)
      if ((found && JSON.stringify(found.value) === JSON.stringify(d)) || await store.set('push/' + id, d, found?.etag ?? null)) return
    }
  }
  /** Phones of these people that still count: the person is here, and signed in with the PIN they have now. */
  const staffDevices = (db: Database, who: string[]) => (db.staffPush ?? []).filter(d => who.includes(d.who) && (d.who === 'owner' ? !!db.ownerPinHash && d.v === db.ownerPinVersion : db.barbers.some(b => b.id === d.who && b.active && b.pinHash && b.pinVersion === d.v))).map(d => d.id)
  /** What a phone has shown it may hear about: bookings and wedding requests it knows the code and number of, its place in line, its place on a waitlist. Never a phone number as such, because anyone can type one. */
  function asked(db: Database, v: any): { push?: string[] }[] {
    const pairs = (l: unknown) => (Array.isArray(l) ? l.slice(0, 20) : []).map(x => ({ code: str(x?.code, 10).toUpperCase(), phone: normalizePhone(x?.phone, db.settings.countryCode) })).filter(x => x.code && x.phone), today = at(db).date
    const own = pairs(v.tickets).flatMap(x => db.bookings.filter(b => b.code === x.code && b.customerId === x.phone))
    return [
      ...db.bookings.filter(b => own.some(o => o === b || (o.customerId === b.customerId && ((!!o.group && o.group === b.group) || (!!o.series && o.series === b.series))))),
      ...pairs(v.weddings).flatMap(x => db.weddings.filter(w => w.code === x.code && normalizePhone(w.phone, db.settings.countryCode) === x.phone)),
      ...db.queue.filter(e => !!v.queue && e.code === v.queue && e.date === today), ...db.waitlist.filter(w => !!v.wait && w.id === v.wait),
    ]
  }
  /** Tells whoever has just become first in line, unless they joined an empty one and are looking at the page. */
  function nextUp(db: Database, raw: (m: Outgoing) => void) {
    const e = inLine(db, at(db).date)[0]
    if (e?.status !== 'waiting' || e.nextTold) return
    e.nextTold = true
    if (e.push?.length) raw(pushOnly(db, 'next', { ...e, customerId: normalizePhone(e.phone, db.settings.countryCode) }, 1200))
  }
  const pushOnly = (db: Database, kind: 'next' | 'tomorrow' | 'again' | 'back' | 'google' | 'earlier' | 'deposit' | 'friend' | 'behind' | 'ontime', f: NoteFacts & { name: string; customerId: string; lang: Lang; push?: string[] }, ttl: number): Outgoing => ({ customerId: f.customerId, name: f.name, kind, devices: f.push, ttl, note: lang => compose(db, customerTexts[kind][lang], f, lang), text: compose(db, customerTexts[kind][f.lang], f, f.lang) })

  const record = (out: Outgoing[], log: Message[]) => transact(store, db => {
    db.messages = [...[...log].reverse(), ...db.messages].slice(0, 300)
    const retry = new Set(out.filter((m, i) => m.kind === 'reminder' && log[i].status === 'failed').map(m => m.bookingId))
    for (const b of db.bookings) if (retry.has(b.id) && (b.reminderTries ?? 0) < 3) b.reminded = false
  })

  const limit = async (req: Request, bucket: string, max: number, windowMs: number) => {
    const ip = req.headers.get('x-real-ip') ?? 'local'
    check((await allowAttempt(store, `${bucket}-${clock().toISOString().slice(0, 10)}`, ip, max, windowMs, clock())).ok, 429, 'slowDown')
  }

  // --- pieces shared by several routes -------------------------------------------------------------------------

  /** `who` does it, so it is their price and their time. */
  function pickItems(db: Database, serviceIds: string[], staff = false, who?: string): BookedItem[] {
    const barber = db.barbers.find(b => b.id === who), items = serviceIds.map(id => db.services.find(s => s.id === id && (s.active || staff)))
    check(items.length && items.every(Boolean), 400, 'service')
    return items.map(x => { const s = asDone(x!, barber); return { id: s.id, name: s.name, nameAr: s.nameAr, nameHe: s.nameHe, price: s.price, duration: s.duration } })
  }
  /** The picture the customer pointed at. One that has since gone from the wall never blocks a booking. */
  function pickCut(db: Database, v: any): Cut | null {
    const x = db.styles.find(x => x.id === v?.styleId)
    return x ? { id: x.id, name: x.name, nameAr: x.nameAr, nameHe: x.nameHe, art: x.art, photo: x.photo, fade: ['low', 'mid', 'high'].includes(v.fade) ? v.fade : '' } : null
  }
  /** Takes products off the shelf and writes the sale down, or refuses the lot. */
  function sell(db: Database, lines: unknown, to: Pick<Sale, 'method' | 'barberId' | 'bookingId'>): Sale {
    const want = new Map<string, number>()
    for (const l of Array.isArray(lines) ? lines.slice(0, 30) : []) { const id = str(l?.id, 20); want.set(id, (want.get(id) ?? 0) + int(l?.qty, 1, 99, 1)) }
    check(want.size, 400, 'product')
    const items = [...want].map(([id, qty]) => {
      const p = db.products.find(x => x.id === id)
      check(p, 404, 'product'); check(p.stock >= qty, 409, 'outOfStock')
      p.stock -= qty
      return { id, name: p.name, nameAr: p.nameAr, nameHe: p.nameHe, price: p.price, cost: p.cost, qty }
    })
    const sale: Sale = { id: newId(), date: at(db).date, createdAt: clock().toISOString(), items, amount: items.reduce((n, i) => n + i.price * i.qty, 0), ...to }
    db.sales.push(sale)
    return sale
  }
  function unsell(db: Database, sale: Sale) {
    for (const i of sale.items) { const p = db.products.find(x => x.id === i.id); if (p) p.stock += i.qty }
    db.sales = db.sales.filter(x => x !== sale)
  }
  const giftByCode = (db: Database, v: unknown): GiftCard => { const code = str(v, 20).toUpperCase().replace(/[^A-Z0-9]/g, ''), g = db.giftCards.find(x => x.code === code); check(g, 404, 'giftCode'); return g }
  const forBarber = (s: Sale): Sale => ({ ...s, items: s.items.map(i => ({ ...i, cost: 0 })) })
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
      price: v.items.reduce((n, i) => n + i.price, 0), createdAt: clock().toISOString(), reminded: false, reviewed: false, cancelledBy: '', payment: null, cut: null, ...v,
    }
    db.bookings.push(booking)
    return booking
  }
  const loyalty = (db: Database, customerId: string): Loyalty => {
    const every = db.settings.loyaltyEvery, stamps = db.customers.find(c => c.id === customerId)?.stamps ?? 0
    return { every, stamps, free: every > 0 && stamps >= every }
  }
  const rewardsOf = (c?: Customer | null) => c?.rewards?.filter(r => !r.used) ?? []
  /** Thanks whoever sent this client, once, when that first visit is over and paid. */
  function thank(db: Database, b: Booking, raw: (m: Outgoing) => void) {
    const host = b.friend && b.payment?.amount ? db.customers.find(c => c.friendCode === b.friend!.code) : undefined
    if (!host || host.rewards?.some(r => r.id === b.id)) return
    host.rewards = [...host.rewards ?? [], { id: b.id, amount: b.friend!.amount, date: at(db).date }]
    const theirs = db.bookings.filter(x => x.customerId === host.id && x.push?.length).at(-1)
    if (theirs) raw({ ...pushOnly(db, 'friend', theirs, 24 * 3600), bookingId: theirs.id, url: '/my?code=' + theirs.code })
  }
  function customerView(db: Database, b: Booking): CustomerBooking {
    const { code, name, phone, items, barberId, date, start, end, price, status, note, reviewed, cut } = b
    const together = b.group ? db.bookings.filter(x => x.group === b.group && x.customerId === b.customerId).sort(inOrder) : []
    return { picture: !!b.picture, cuts: db.customers.find(c => c.id === b.customerId)?.cuts?.length ?? 0, party: together.map(({ code, name, date, start, end, items, price, status }) => ({ code, name, date, start, end, items, price, status })), partyMinutes: together.reduce((n, x) => n + (x.status === 'booked' ? x.end - x.start : 0), 0), booking: { code, name, phone, items, barberId, date, start, end, price, status, note, reviewed, cut }, loyalty: loyalty(db, b.customerId), friend: friendOf(db, b.customerId), canChange: canChange(db, b),
      deposit: b.status !== 'booked' ? null : b.deposit ? { amount: b.deposit.amount, state: 'paid' } : b.due ? { amount: b.due, state: b.saidPaid ? 'said' : 'due' } : null,
      late: maySayLate(b, at(db)) ? b.late ?? 0 : null, behind: b.status === 'booked' && b.date === at(db).date ? behindOn(db.barbers.find(x => x.id === b.barberId), b.date) : 0,
      sooner: mayBeSooner(b) ? !!b.sooner : null, earlier: b.earlier && b.sooner && canChange(db, b) && before(b.earlier, b) && chairsFor(db, b, b.earlier.date).some(s => s.start === b.earlier!.start) ? b.earlier : null }
  }
  function friendOf(db: Database, customerId: string): CustomerBooking['friend'] {
    const c = db.customers.find(x => x.id === customerId), waiting = rewardsOf(c).map(r => r.amount), off = c?.blocked ? 0 : db.settings.friendOff ?? 0
    return off || waiting.length ? { off, code: c?.friendCode ?? '', waiting } : null
  }
  const canChange = (db: Database, b: Booking) => b.status === 'booked' && !b.wedding && minutesUntil(at(db), b) >= db.settings.cancelHours * 60
  /** Moving several people or a whole wedding is a talk with the shop, not one tap. */
  const mayBeSooner = (b: Booking) => b.status === 'booked' && !b.group && !b.wedding
  const before = (x: { date: string; start: number }, y: { date: string; start: number }) => x.date < y.date || (x.date === y.date && x.start < y.start)
  /** Where this booking could go that day, in the same chair. */
  const chairsFor = (db: Database, b: Booking, date: string) => daySlots(db, { date, serviceIds: ids(b.items.map(i => i.id)), barberId: b.barberId, now: at(db), ignore: [b.id], length: b.end - b.start })
  const inOrder = (x: Booking, y: Booking) => x.date.localeCompare(y.date) || x.start - y.start
  const minutesUntil = (now: Moment, b: Pick<Booking, 'date' | 'start'>) => (Date.parse(b.date) - Date.parse(now.date)) / 60000 + b.start - now.minute
  function findMine(db: Database, v: any) {
    const code = str(v.code, 10).toUpperCase(), customerId = normalizePhone(v.phone, db.settings.countryCode)
    const b = db.bookings.find(x => x.code === code && x.customerId === customerId)
    check(b && customerId, 404, 'notFound')
    return b
  }
  interface Freed { date: string; start: number; end: number; /** Empty for every chair. */ barberId: string }
  const freedBy = ({ date, start, end, barberId }: Freed): Freed => ({ date, start, end, barberId })
  /** After a chair opens up, tell the first person waiting for that day whose cut now fits. When there is nobody to tell, the ones booked later who would come sooner hear of it. `not` left this chair themselves. */
  function chairOpened(db: Database, free: Freed, say: (kind: TemplateKey, to: WaitTo) => void, raw: (m: Outgoing) => void, not: string[] = []) {
    const { date } = free
    const next = db.waitlist.find(w => w.date === date && w.status === 'waiting' && daySlots(db, { date, serviceIds: w.serviceIds, barberId: w.barberId, now: at(db), length: w.length, each: w.each }).length)
    if (next) { next.status = 'notified'; say('waitlist', { customerId: normalizePhone(next.phone, db.settings.countryCode), name: next.name, lang: next.lang, date, push: next.push }) }
    if (next && (next.push?.length || sms.on)) return
    let told = 0
    for (const b of db.bookings.filter(x => x.sooner && x.push?.length && mayBeSooner(x) && !not.includes(x.id) && (!free.barberId || x.barberId === free.barberId) && before(free, x) && canChange(db, x)).sort(inOrder)) {
      // Only what came free just now: any other free time was there to be picked all along.
      const touch = chairsFor(db, b, date).filter(s => s.start < free.end && s.start + b.end - b.start > free.start && before({ date, start: s.start }, b)), slot = touch.find(s => s.start >= free.start) ?? touch.at(-1)
      if (!slot) continue
      b.earlier = { date, start: slot.start }
      raw({ ...pushOnly(db, 'earlier', { ...b, ...b.earlier }, 2 * 3600), bookingId: b.id, url: '/my?code=' + b.code })
      if (++told === 3) return
    }
  }
  type WaitTo = Parameters<typeof fromTemplate>[2]

  /** Resolves "anyone" to the free barber who asks least, and among those the one with the fewest bookings that day. */
  function claim(db: Database, q: { date: unknown; start: unknown; serviceIds: string[]; each?: string[]; barberId: string; ignore?: string[]; length?: number }) {
    check(isDate(q.date) && typeof q.start === 'number', 400, 'time')
    const slot = daySlots(db, { date: q.date, serviceIds: q.serviceIds, barberId: q.barberId, now: at(db), ignore: q.ignore, length: q.length, each: q.each }).find(s => s.start === q.start)
    check(slot, 409, 'taken')
    const load = (id: string) => db.bookings.filter(b => b.barberId === id && b.date === q.date && b.status !== 'cancelled').length
    const cost = (id: string) => (q.each ?? q.serviceIds).reduce((n, x) => { const s = db.services.find(s => s.id === x); return n + (s ? asDone(s, db.barbers.find(b => b.id === id)).price : 0) }, 0)
    return { date: q.date, start: slot.start, barberId: [...slot.barberIds].sort((a, b) => cost(a) - cost(b) || load(a) - load(b))[0] }
  }

  const place = (db: Database, e: QueueEntry): QueuePlace => {
    const line = inLine(db, at(db).date), i = line.findIndex(x => x.id === e.id)
    return { code: e.code, status: e.status, ahead: Math.max(0, i), minutes: i < 0 ? 0 : Math.max(0, queueWaits(db, at(db))[i]), name: e.name }
  }

  // --- customers -----------------------------------------------------------------------------------------------

  async function publicRoute(req: Request, path: string, url: URL, body: any): Promise<Response | null> {
    const route = `${req.method} ${path}`
    if (route === 'GET config') {
      const { db } = await loadDatabase(store), now = at(db), { templates: _t, templatesAr: _a, templatesHe: _h, ...settings } = db.settings
      const shown = db.reviews.filter(r => r.status === 'shown')
      return json({
        settings, services: db.services.filter(s => s.active),
        barbers: db.barbers.filter(b => b.active).map(({ pinHash: _p, pinVersion: _v, commission: _c, ownsHours: _o, behind: _b, goal: _g, ...b }) => ({ ...b, dates: b.dates.filter(d => d.date >= now.date) })),
        styles: onWall(db.styles, db.services),
        products: db.products.filter(p => p.active).map(({ id, name, nameAr, nameHe, price, photo, stock }) => ({ id, name, nameAr, nameHe, price, photo, inStock: stock > 0 })),
        reviews: shown.slice(-12).reverse().map(({ id, name, barberId, rating, text, createdAt }) => ({ id, name, barberId, rating, text, createdAt })),
        rating: rated(shown),
        nextFree: Object.fromEntries(db.barbers.filter(b => b.active).map(b => [b.id, nextFree(db, b, now)])),
        photos: db.photos, queue: queueSummary(db, now), today: now.date, now: now.minute, needsSetup: !db.ownerPinHash, smsOn: sms.on, live: live && (!needsOwner || !!db.ownerPinHash), shops, packages: db.packages.filter(p => p.active),
        ratings: Object.fromEntries(db.barbers.filter(b => b.active).map(b => [b.id, rated(shown.filter(r => r.barberId === b.id))])),
      } satisfies PublicConfig)
    }
    if (route === 'GET slots' || route === 'GET days') {
      const { db } = await loadDatabase(store), serviceIds = ids((url.searchParams.get('services') ?? '').split(',')), barberId = url.searchParams.get('barber') ?? 'any', now = at(db), length = int(Number(url.searchParams.get('length')), 0, 720, 0), each = eachOne((url.searchParams.get('each') ?? '').split(','))
      if (path === 'days') return json(dayStates(db, { serviceIds, barberId, now, length, each }))
      const date = url.searchParams.get('date')
      check(isDate(date), 400, 'time')
      return json(daySlots(db, { date, serviceIds, barberId, now, length, each }))
    }
    if (['POST bookings', 'POST queue', 'POST waitlist', 'POST weddings', 'POST my/move'].includes(route)) check(live && (!needsOwner || !!(await loadDatabase(store)).db.ownerPinHash), 403, 'notLive')
    if (route === 'GET push/key') { check(push, 404, 'notFound'); return json({ key: await push.key() }) }
    if (route === 'POST push') {
      check(push, 404, 'notFound'); await limit(req, 'push', 80, 900e3)
      const sub = readSub(body.sub), lang = langOf(body.lang)
      check(sub, 400, 'push')
      const id = await deviceId('customer', sub.endpoint), { db } = await loadDatabase(store), found = asked(db, body)
      check(found.length, 404, 'notFound')
      if (found.some(x => !x.push?.includes(id))) await transact(store, db => { for (const x of asked(db, body)) x.push = [...new Set([...x.push ?? [], id])].slice(-5) })
      await keepDevice(id, { sub, lang })
      return json({ ok: true, sent: body.hello === true && await toPhones([id], lang => ({ title: shopTitle(db, lang), body: customerTexts.hello[lang], url: base + (body.queue ? '/queue' : '/my'), tag: 'hello' }), site(url), 300) })
    }
    if (route === 'POST push/off') { await limit(req, 'push', 80, 900e3); await store.delete('push/' + await deviceId('customer', str(body.endpoint, 1000))); return json({ ok: true }) }
    if (route === 'POST weddings') {
      await limit(req, 'write', 40, 3600e3)
      return json(await commit(site(url), (db, _say, _raw, ring) => {
        const p = person(db, body), pack = db.packages.find(x => x.id === body.packageId && x.active), place = body.place === 'away' ? 'away' as const : 'shop' as const
        check(!remember(db, p)!.blocked, 403, 'blocked')
        check(pack && (pack.place === 'both' || pack.place === place), 400, 'package'); check(isDate(body.date) && body.date >= at(db).date && body.date <= addDays(at(db).date, 730), 400, 'time')
        const address = str(body.address, 200), people = int(body.people, 1, 30, 1), barberId = db.barbers.some(b => b.id === body.barberId && b.active && b.weddings) ? body.barberId as string : 'any'
        check(place === 'shop' || address, 400, 'address')
        check(db.weddings.filter(w => normalizePhone(w.phone, db.settings.countryCode) === p.customerId && (w.status === 'new' || w.status === 'offered')).length < 3, 409, 'tooMany')
        let code = randomCode()
        while (db.weddings.some(w => w.code === code) || db.bookings.some(b => b.code === code)) code = randomCode()
        const sum = quote(pack, { people, place })
        const w: Wedding = { id: newId(), code, name: p.name, phone: p.phone, lang: langOf(body.lang), packageId: pack.id, pack: { id: pack.id, name: pack.name, nameAr: pack.nameAr, nameHe: pack.nameHe }, estimate: sum.price, minutes: sum.minutes, barberId, date: body.date, ready: int(body.ready, 0, 1439, 960), place, address, people, trial: !!body.trial, note: str(body.note, 400), status: 'new', offer: null, createdAt: clock().toISOString() }
        db.weddings.unshift(w)
        ring('ask', w, db.barbers.filter(b => b.weddings && (barberId === 'any' || b.id === barberId)).map(b => b.id))
        return weddingView(w)
      }, 'public'), 201)
    }
    if (route === 'POST weddings/find' || route === 'POST weddings/answer') {
      await limit(req, 'find', 80, 900e3)
      const mine = (db: Database) => { const phone = normalizePhone(body.phone, db.settings.countryCode), w = db.weddings.find(x => x.code === str(body.code, 10).toUpperCase() && normalizePhone(x.phone, db.settings.countryCode) === phone); check(w && phone, 404, 'notFound'); return w }
      if (path === 'weddings/find') { const { db } = await loadDatabase(store); return json(weddingView(mine(db))) }
      return json(await commit(site(url), (db, say, _raw, ring) => {
        const w = mine(db)
        if (body.action === 'accept') { 
          check(live, 403, 'notLive'); check(w.status === 'offered' && w.offer, 409, 'notActive')
          // He says yes to what he read. The shop may have sent another price since.
          check(JSON.stringify(terms(w.offer)) === JSON.stringify(terms(body.seen)), 409, 'offerChanged'); const b = bookWedding(db, w); say('confirm', b); ring('new', b, w.offer.barberIds)
        }
        else if (body.action === 'decline') { check(w.status === 'new' || w.status === 'offered', 409, 'notActive'); w.status = 'declined' }
        else check(false, 400, 'action')
        return weddingView(w)
      }, 'public'))
    }
    if (route === 'POST bookings') {
      await limit(req, 'write', 40, 3600e3)
      const booking = await commit(site(url), (db, say, _raw, ring) => {
        const p = person(db, body), known = remember(db, p)!, guests: any[] = Array.isArray(body.guests) ? body.guests : []
        check(!known.blocked, 403, 'blocked'); check(guests.length <= 3, 400, 'tooManyPeople')
        const party = [{ name: p.name, items: pickItems(db, ids(body.serviceIds)), cut: pickCut(db, body) }, ...guests.map(g => {
          const name = plainName(g?.name)
          check(name, 400, 'name')
          return { name, items: pickItems(db, ids(g.serviceIds)), cut: pickCut(db, g) }
        })]
        // One unbroken stretch in one chair, so nobody waits for the others. It fits as a whole or not at all.
        const now = at(db), each = party.flatMap(x => x.items.map(i => i.id)), slot = claim(db, { date: body.date, start: body.start, serviceIds: ids(each), each, barberId: str(body.barberId, 20) || 'any' })
        const off = quietOff(db.settings, slot.date, slot.start)
        for (const x of party) x.items = atQuiet(pickItems(db, x.items.map(i => i.id), false, slot.barberId), off)
        // What they were shown is the most they pay.
        check(typeof body.price !== 'number' || party.flatMap(x => x.items).reduce((n, i) => n + i.price, 0) <= body.price, 409, 'priceChanged')
        const live = db.bookings.filter(b => b.customerId === p.customerId && b.status === 'booked' && b.date >= now.date && !b.series)
        check(new Set(live.map(b => b.group ?? b.id)).size < db.settings.maxActivePerPhone, 409, 'tooMany')
        const group = guests.length ? newId() : undefined
        // A friend's link counts for people who are new here, never for oneself, and never stands in the way of a booking.
        const worth = db.settings.friendOff ?? 0, code = str(body.friend, 10).toUpperCase(), host = worth && code ? db.customers.find(c => c.friendCode === code) : undefined
        const friend = host && host !== known && !host.blocked && !known.visits && !db.bookings.some(b => b.customerId === p.customerId && b.status !== 'cancelled') ? { code, amount: worth } : undefined
        let start = slot.start
        const [b] = party.map((x, i) => { const made = newBooking(db, { ...p, name: x.name }, { items: x.items, cut: x.cut, ...slot, start, group, source: 'online', ...(isVia(body.via) && { via: body.via }), ...(!i && friend && { friend }), note: i ? '' : str(body.note, 200), lang: langOf(body.lang) }); start = made.end; return made })
        // One deposit for the visit, however many come along. Whether it is asked for after missed visits only is said beforehand, whom that meets is not.
        if (asksDeposit(db.settings, known) && b.price) b.due = Math.min(db.settings.depositAsk, b.price)
        db.waitlist = db.waitlist.filter(w => !(w.date === b.date && normalizePhone(w.phone, db.settings.countryCode) === p.customerId))
        if (db.settings.autoConfirm) say('confirm', b)
        ring('new', { ...b, name: party.length > 1 ? `${b.name} +${party.length - 1}` : b.name, items: party.flatMap(x => x.items) }, [b.barberId])
        return customerView(db, b)
      }, 'public')
      return json(booking, 201)
    }
    if (route === 'POST my/find') {
      await limit(req, 'find', 80, 900e3)
      const { db } = await loadDatabase(store)
      return json(customerView(db, findMine(db, body)))
    }
    if (route === 'POST my/friend') {
      await limit(req, 'find', 80, 900e3)
      return json(await transact(store, db => {
        const b = findMine(db, body), c = remember(db, b)
        check(db.settings.friendOff && c && !c.blocked, 409, 'notActive')
        // Longer than the code of a booking, and never one: whoever gets the link must not be able to open the booking of whoever sent it.
        while (!c.friendCode) { const code = randomCode(8); if (!db.customers.some(x => x.friendCode === code)) c.friendCode = code }
        return customerView(db, b)
      }))
    }
    if (route === 'POST my/pictures') {
      await limit(req, 'find', 80, 900e3)
      const { db } = await loadDatabase(store), b = findMine(db, body)
      return json(await showPictures(db, b.customerId, b.picture))
    }
    if (route === 'POST my/picture') {
      await limit(req, 'write', 40, 3600e3)
      const fit = (db: Database) => { const b = findMine(db, body); check(b.status === 'booked', 409, 'notActive'); return b }
      fit((await loadDatabase(store)).db)
      return json(await swapPicture(body.data, (db, id) => { const b = fit(db), old = b.picture; if (id) b.picture = id; else delete b.picture; return { gone: old ? [old] : [], out: customerView(db, b) } }))
    }
    if (route === 'POST my/cut/off') {
      await limit(req, 'find', 80, 900e3)
      return json(await swapPicture('', db => { const b = findMine(db, body); return { gone: dropCut(db, b.customerId, body.id), out: customerView(db, b) } }))
    }
    if (route === 'POST my/cancel' || route === 'POST my/move' || route === 'POST my/review' || route === 'POST my/sooner' || route === 'POST my/paid' || route === 'POST my/late') {
      await limit(req, 'find', 80, 900e3)
      return json(await commit(site(url), (db, say, raw, ring) => {
        const b = findMine(db, body)
        if (path === 'my/review') {
          check(b.status === 'done' && !b.reviewed, 409, 'noReview')
          b.reviewed = true
          db.reviews.push({ id: newId(), bookingId: b.id, name: b.name.split(' ')[0], barberId: b.barberId, rating: int(body.rating, 1, 5, 5), text: str(body.text, 400), createdAt: clock().toISOString(), status: 'pending' })
          return customerView(db, b)
        }
        check(b.status === 'booked', 409, 'notActive')
        if (path === 'my/sooner') { check(mayBeSooner(b), 409, 'notActive'); b.sooner = body.on === true; if (!b.sooner) delete b.earlier; return customerView(db, b) }
        if (path === 'my/paid') { check(b.due && !b.deposit, 409, 'notActive'); if (!b.saidPaid) ring('paid', b, [b.barberId]); b.saidPaid = true; return customerView(db, b) }
        if (path === 'my/late') {
          const minutes = body.minutes
          check(maySayLate(b, at(db)), 409, 'notActive'); check(minutes === 0 || LATE.includes(minutes), 400, 'time')
          if ((b.late ?? 0) !== minutes) {
            for (const x of db.bookings) if (x === b || (b.group && x.group === b.group && x.customerId === b.customerId && x.date === b.date && x.status === 'booked')) { if (minutes) x.late = minutes; else delete x.late }
            ring(minutes ? 'late' : 'coming', { ...b, n: minutes }, [b.barberId])
          }
          return customerView(db, b)
        }
        const together = body.everyone && b.group ? db.bookings.filter(x => x.group === b.group && x.customerId === b.customerId && x.status === 'booked').sort(inOrder) : [b]
        check(together.every(x => customerView(db, x).canChange), 409, 'tooLate')
        const oldDates = [...new Set(together.map(x => x.date))], freed = together.map(freedBy)
        if (path === 'my/cancel') { for (const x of together) { x.status = 'cancelled'; x.cancelledBy = 'customer' } for (const d of oldDates) say('cancelled', together.find(x => x.date === d)!); ring('off', together[0], together.map(x => x.barberId)) }
        else {
          const long = (x: Booking) => x.end - x.start, was = together.map(x => x.barberId)
          const slot = claim(db, { date: body.date, start: body.start, serviceIds: ids(together.flatMap(x => x.items.map(i => i.id))), barberId: str(body.barberId, 20) || b.barberId, ignore: together.map(x => x.id), length: together.reduce((n, x) => n + long(x), 0) })
          // Another time can be another price. Nobody pays more than they agreed to or have just seen.
          const off = quietOff(db.settings, slot.date, slot.start), next = together.map(x => x.wedding ? x.items : movedTo(x.items, off, x.deposit?.amount)), old = together.reduce((n, x) => n + x.price, 0), now = next.reduce((n, l) => n + sum(l), 0)
          check(now <= Math.max(old, typeof body.price === 'number' ? body.price : 0), 409, 'priceChanged')
          together.forEach((x, k) => { x.items = next[k]; x.price = sum(next[k]); if (x.due) x.due = Math.min(x.due, x.price) })
          let start = slot.start
          for (const x of together) { const end = start + long(x); Object.assign(x, slot, { start, end, reminded: false, reminderTries: 0, eve: false, earlier: undefined, late: undefined, told: undefined }); start = end }
          say('moved', together[0]); ring('moved', together[0], [...was, together[0].barberId])
        }
        for (const d of oldDates) { const that = freed.filter(f => f.date === d); chairOpened(db, { ...that[0], start: Math.min(...that.map(f => f.start)), end: Math.max(...that.map(f => f.end)) }, say, raw, together.map(x => x.id)) }
        return customerView(db, b)
      }, 'public'))
    }
    if (route === 'POST waitlist') {
      await limit(req, 'write', 40, 3600e3)
      return json(await transact(store, db => {
        const p = person(db, body), items = pickItems(db, ids(body.serviceIds))
        check(isDate(body.date) && body.date >= at(db).date, 400, 'time')
        db.waitlist = db.waitlist.filter(w => !(w.date === body.date && normalizePhone(w.phone, db.settings.countryCode) === p.customerId))
        const id = newId()
        db.waitlist.push({ id, name: p.name, phone: p.phone, lang: langOf(body.lang), serviceIds: items.map(i => i.id), ...(body.each ? { each: eachOne(body.each) } : { length: Math.max(int(body.length, 0, 600, 0), items.reduce((n, i) => n + i.duration, 0)) }), barberId: str(body.barberId, 20) || 'any', date: body.date, createdAt: clock().toISOString(), status: 'waiting' })
        return { ok: true, id }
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
      return json(await commit(site(url), (db, _say, raw) => { const e = find(db); if (e.status === 'waiting' || e.status === 'called') e.status = 'left'; nextUp(db, raw); return place(db, e) }))
    }
    const image = path.match(/^img\/([a-z0-9]+)$/)
    if (image && req.method === 'GET') {
      const found = await store.get<{ type: string; data: string }>('img/' + image[1])
      check(found, 404, 'notFound')
      return new Response(Uint8Array.from(atob(found.value.data), c => c.charCodeAt(0)), { headers: { 'content-type': found.value.type, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } })
    }
    return null
  }

  // --- weddings ------------------------------------------------------------------------------------------------

  const terms = (o: any) => o && [o.price, o.deposit, o.start, o.end, o.trial?.date ?? '', o.trial?.start ?? 0]
  const weddingView = ({ id: _i, phone: _p, lang: _l, push: _d, ...w }: Wedding): WeddingView => w
  /** The groom said yes: the first barber gets the booking, the others have the same time taken. All of it fits or none of it happens. */
  function bookWedding(db: Database, w: Wedding): Booking {
    const o = w.offer
    check(w.status === 'offered' && o, 409, 'notActive'); check(w.date >= at(db).date, 409, 'tooLate')
    const free = (barberId: string, date: string, start: number, end: number) => check(db.barbers.some(b => b.id === barberId && b.active) && !busy(db, barberId, date).some(t => overlaps(t, { start, end })), 409, 'taken')
    for (const id of o.barberIds) free(id, w.date, o.start, o.end)
    const p = { name: w.name, phone: w.phone, customerId: normalizePhone(w.phone, db.settings.countryCode) }, [lead, ...rest] = o.barberIds
    remember(db, p)
    const item = (price: number, duration: number): BookedItem => ({ ...w.pack, price, duration })
    if (o.trial && (o.trial.date > at(db).date || (o.trial.date === at(db).date && o.trial.start > at(db).minute))) { free(lead, o.trial.date, o.trial.start, o.trial.start + TRIAL); newBooking(db, p, { items: [item(0, TRIAL)], barberId: lead, date: o.trial.date, start: o.trial.start, source: 'online', lang: w.lang, trialOf: w.id }) }
    db.blocks.push(...rest.map((barberId): Block => ({ id: newId(), barberId, date: w.date, start: o.start, end: o.end, reason: w.name, wedding: w.id })))
    w.status = 'accepted'
    return newBooking(db, p, { items: [item(o.price, o.end - o.start)], barberId: lead, date: w.date, start: o.start, source: 'online', lang: w.lang, note: [w.address, w.note].filter(Boolean).join('\n').slice(0, 400), wedding: w.id })
  }
  const TRIAL = 30
  /** Everything a cancelled booking lets go of. */
  function release(db: Database, b: Booking) {
    if (!b.wedding) return
    db.blocks = db.blocks.filter(x => x.wedding !== b.wedding)
    for (const x of db.bookings) if (x.trialOf === b.wedding && x.status === 'booked') { x.status = 'cancelled'; x.cancelledBy = 'staff' }
    const w = db.weddings.find(x => x.id === b.wedding); if (w) w.status = 'cancelled'
  }
  /** Requests a barber may answer: all of them for the owner; for a wedding barber, their own and the ones for anyone. */
  const answers = (db: Database, session: Session, w: Wedding) => session.role === 'owner' || (!!db.barbers.find(b => b.id === session.barberId)?.weddings && (w.offer ? w.offer.barberIds.includes(session.barberId) : w.barberId === 'any' || w.barberId === session.barberId))

  // --- hours ---------------------------------------------------------------------------------------------------

  /** Makes a change to working time. If people are already booked in what it takes away, nothing is saved until the staff say what happens to them. */
  function reschedule(db: Database, v: any, apply: () => void, say: Parameters<Parameters<typeof commit>[1]>[1]) {
    type Held = Pick<Booking, 'id' | 'name' | 'date' | 'start' | 'end' | 'barberId' | 'wedding'>
    const today = at(db).date, chair = (id: string) => db.barbers.find(x => x.id === id)!
    /** What still speaks for this time: the day is worked at all, it is inside the hours, and which blocks lie over it. A booking may already be missing one of these and lose another. */
    const standing = (b: Held) => ({ day: !!dayFor(db, chair(b.barberId), b.date), hours: fits(db, chair(b.barberId), b), blocks: new Set(db.blocks.filter(k => k.date === b.date && k.wedding !== (b.wedding ?? '') && (!k.barberId || k.barberId === b.barberId) && overlaps(blocked(k), b)).map(k => k.id)) })
    const booked = db.bookings.filter(b => b.status === 'booked' && b.date >= today)
    // The other barbers of a wedding hold a block, not a booking. An offer nobody has answered holds nothing yet.
    const helping = db.blocks.filter(k => k.wedding && k.date >= today).map((k): Held => ({ ...k, name: k.reason }))
    const open = db.weddings.filter(w => w.status === 'offered' && w.offer && w.date >= today).flatMap(w => w.offer!.barberIds.filter(chair).map(barberId => ({ w, held: { id: w.id, name: w.name, date: w.date, start: w.offer!.start, end: w.offer!.end, barberId } as Held })))
    const before = new Map([...booked, ...helping, ...open.map(x => x.held)].map(b => [b, standing(b)]))
    apply()
    const loses = (b: Held) => { const was = before.get(b)!, is = standing(b); return (was.day && !is.day) || (was.hours && !is.hours) || [...is.blocks].some(k => !was.blocks.has(k)) }
    const affected = booked.filter(loses), helpers = helping.filter(h => loses(h) && !affected.some(b => b.wedding === h.wedding)), brief = (b: Held): AffectedBooking => ({ id: b.id, name: b.name, date: b.date, start: b.start, end: b.end, barberId: b.barberId })
    // The groom must not say yes to a day that is no longer there: it goes back to the shop to answer again.
    if (v.then !== 'keep') for (const x of open) if (loses(x.held)) { x.w.status = 'new'; x.w.offer = null }
    const list = [...affected, ...helpers].map(brief)
    if (list.length && !['keep', 'cancel', 'swap'].includes(v.then)) throw new Preview({ saved: false, affected: list, left: [] })
    const left: AffectedBooking[] = v.then === 'keep' ? [] : helpers.map(brief)
    for (const b of affected) {
      if (v.then === 'cancel') { b.status = 'cancelled'; b.cancelledBy = 'staff'; release(db, b); if (b.customerId) say('cancelled', b) }
      if (v.then === 'swap') {
        const to = b.wedding ? undefined : barbersFor(db, 'any', b.items.map(x => x.id)).find(x => x.id !== b.barberId && !x.paused && fits(db, x, b) && !busy(db, x.id, b.date).some(t => overlaps(t, b)))
        if (to) { b.barberId = to.id; if (b.customerId) say('moved', b) } else left.push(brief(b))
      }
    }
    return { saved: true, affected: list, left }
  }
  const preview = async (run: Promise<object>) => { try { return await run } catch (e) { if (e instanceof Preview) return e.result; throw e } }

  function joinQueue(db: Database, v: any, phoneRequired: boolean): QueueEntry {
    const p = person(db, v, phoneRequired), items = pickItems(db, ids(v.serviceIds)), today = at(db).date
    const known = remember(db, p)
    check(!known?.blocked, 403, 'blocked')
    check(!p.customerId || !inLine(db, today).some(e => normalizePhone(e.phone, db.settings.countryCode) === p.customerId), 409, 'inQueue')
    const barberId = str(v.barberId, 20) || 'any'
    check(barbersFor(db, barberId, items.map(i => i.id)).length, 409, 'service')
    const e: QueueEntry = { id: newId(), code: randomCode(), name: p.name, phone: p.phone, lang: langOf(v.lang), serviceIds: items.map(i => i.id), barberId, date: today, joinedAt: clock().toISOString(), status: 'waiting' }
    db.queue.push(e)
    if (inLine(db, today)[0] === e) e.nextTold = true
    return e
  }

  // --- signing in ----------------------------------------------------------------------------------------------

  async function authRoute(req: Request, path: string, body: any): Promise<Response | null> {
    if (req.method !== 'POST') return null
    if (path === 'auth/setup') {
      await limit(req, 'setup', 10, 900e3)
      check(/^\d{6,12}$/.test(str(body.pin, 20)), 400, 'pinShort'); check(!setupCode || body.setupCode === setupCode, 403, 'setupCode')
      const hash = await hashPin(str(body.pin, 20))
      return json({ token: await transact(store, db => {
        check(!db.ownerPinHash, 403, 'alreadySetUp')
        db.ownerPinHash = hash; db.ownerPinVersion++
        return signToken(db, 'owner', clock())
      }) })
    }
    if (path === 'auth/login') {
      const who = str(body.who, 20), pin = str(body.pin, 20), ip = req.headers.get('x-real-ip') ?? 'local'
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
      const list = [...first.db.bookings], sales = [...first.db.sales], start = addDays(from, -(1 + daysBetween(from, to)))
      // Visits up to two years later count too, the furthest a wedding can be asked for: a deposit may have been paid in this period.
      const within = (key: string, last = to) => key.slice(-7) >= start.slice(0, 7) && key.slice(-7) <= last.slice(0, 7)
      for (const key of await store.list('archive/')) if (within(key, addDays(to, 740))) list.push(...(await store.get<Booking[]>(key))!.value)
      for (const key of await store.list('sales/')) if (within(key)) sales.push(...(await store.get<Sale[]>(key))!.value)
      return json(buildReport(list.filter(b => mine(b.barberId)), first.db.barbers.filter(b => mine(b.id)), from, to, {
        sales: sales.filter(x => mine(x.barberId)), giftCards: owner ? first.db.giftCards : [], expenses: owner ? first.db.expenses : [],
      }, owner))
    }
    if (route === 'POST staff/push') {
      check(push, 404, 'notFound')
      const sub = readSub(body.sub), lang = langOf(body.lang), who = owner ? 'owner' : session.barberId
      check(sub, 400, 'push')
      const id = await deviceId('staff', sub.endpoint), v = (db: Database) => owner ? db.ownerPinVersion : db.barbers.find(b => b.id === who)?.pinVersion ?? -1
      // One phone is one person at a time: whoever signed in on it last.
      if (!first.db.staffPush?.some(d => d.id === id && d.who === who && d.v === v(first.db))) await transact(store, async db => { check(await readToken(db, token, clock()), 401, 'signIn'); db.staffPush = [{ id, who, v: v(db) }, ...(db.staffPush ?? []).filter(d => d.id !== id)].slice(0, 60) })
      await keepDevice(id, { sub, lang })
      return json({ ok: true, sent: body.hello === true && await toPhones([id], lang => ({ title: shopTitle(first.db, lang), body: customerTexts.hello[lang], url: base + '/staff', tag: 'hello' }), site(url), 300) })
    }
    if (route === 'POST staff/push/off') {
      const id = await deviceId('staff', str(body.endpoint, 1000))
      await transact(store, db => { db.staffPush = (db.staffPush ?? []).filter(d => d.id !== id) }); await store.delete('push/' + id)
      return json({ ok: true })
    }
    const history = path.match(/^staff\/customers\/([\w-]+)$/)
    if (history && req.method === 'GET') return json(first.db.bookings.filter(b => b.customerId === history[1] && mine(b.barberId)).sort((a, b) => inOrder(b, a)))
    if (history && req.method === 'PUT') return json(await transact(store, db => {
      const c = db.customers.find(x => x.id === history[1])
      check(c && (owner || clientsOf(db, session.barberId).has(c.id)), 404, 'notFound')
      if ('note' in body) c.note = str(body.note, 500)
      if (owner && 'name' in body) c.name = str(body.name, 60) || c.name
      if (owner && typeof body.blocked === 'boolean') c.blocked = body.blocked
      if (owner && body.forgive === true) c.forgiven = c.noShows
      return owner ? c : { ...c, spent: 0 } // takings stay with the owner
    }))

    if (route === 'POST staff/behind') {
      const minutes = body.minutes, barberId = owner ? str(body.barberId, 20) : session.barberId, clients: BehindClient[] = []
      let sent: Outgoing[] = []
      check(minutes === 0 || BEHIND.includes(minutes), 400, 'time')
      await commit(site(url), (db, _say, raw) => {
        const barber = db.barbers.find(b => b.id === barberId && b.active), now = at(db)
        check(barber, 404, 'notFound'); clients.length = 0; sent = []
        if (minutes) barber.behind = { date: now.date, minutes }; else delete barber.behind
        for (const b of db.bookings.filter(b => b.barberId === barberId && b.date === now.date && b.status === 'booked' && b.customerId).sort(inOrder)) {
          // Whoever heard one time must hear the next one too, or they come at the wrong hour.
          const near = b.start >= now.minute - 30 && b.start <= now.minute + SOON, first = !clients.some(c => c.customerId === b.customerId && b.group && db.bookings.find(x => x.id === c.id)?.group === b.group)
          if (!first || !(near || b.told) || (!minutes && !b.told)) continue
          clients.push({ id: b.id, name: b.name, customerId: b.customerId, lang: b.lang, start: b.start, told: b.told === minutes && !!b.push?.length, text: `${shopTitle(db, b.lang)}: ${compose(db, customerTexts[minutes ? 'behind' : 'ontime'][b.lang], { ...b, n: minutes }, b.lang)}` })
          if ((b.told ?? 0) !== minutes) { const m = { ...pushOnly(db, minutes ? 'behind' : 'ontime', { ...b, n: minutes }, 3600), bookingId: b.id, url: '/my?code=' + b.code }; sent.push(m); raw(m) }
          if (minutes) b.told = minutes; else delete b.told
        }
      })
      return json({ clients: clients.map(c => ({ ...c, told: c.told || sent.some(m => m.bookingId === c.id && m.pushed) })) })
    }
    if (route === 'POST staff/bookings') return json(await commit(site(url), (db, say) => {
      const p = person(db, body, false), barberId = owner ? str(body.barberId, 20) : session.barberId, items = pickItems(db, ids(body.serviceIds), true, barberId)
      check(db.barbers.some(b => b.id === barberId && b.active), 400, 'barber'); check(isDate(body.date), 400, 'time')
      const start = int(body.start, 0, LATEST - 5, -1), length = items.reduce((n, i) => n + i.duration, 0), barber = db.barbers.find(b => b.id === barberId)!
      check(start >= 0, 400, 'time')
      const free = (date: string) => !busy(db, barberId, date).some(t => overlaps(t, { start, end: start + length }))
      check(free(body.date), 409, 'taken')
      remember(db, p)
      const weeks = int(body.repeat?.weeks, 1, 8, 1), times = body.repeat ? int(body.repeat.times, 2, 26, 2) : 1, series = times > 1 ? newId() : undefined, skipped: string[] = []
      const add = (date: string) => newBooking(db, p, { items: atQuiet(items, quietOff(db.settings, date, start)), cut: pickCut(db, body), barberId, date, start, series, source: 'staff', note: str(body.note, 200), lang: langOf(body.lang) })
      const b = add(body.date)
      for (let i = 1; i < times; i++) { const date = addDays(body.date, i * weeks * 7); if (hoursFor(db, barber, date) && free(date)) add(date); else skipped.push(date) }
      if (p.customerId && body.notify) say('confirm', b)
      return { booking: b, skipped }
    }), 201)

    const shown = path.match(/^staff\/(pictures|cuts)\/([\w-]+)$/)
    if (shown && req.method === 'GET') {
      const b = shown[1] === 'pictures' ? first.db.bookings.find(x => x.id === shown[2] && mine(x.barberId)) : undefined
      check(b || (shown[1] === 'cuts' && (owner || clientsOf(first.db, session.barberId).has(shown[2]))), 404, 'notFound')
      return json(await showPictures(first.db, b ? b.customerId : shown[2], b?.picture))
    }
    const old = path.match(/^staff\/cuts\/([\w-]+)\/(\w+)$/)
    if (old && req.method === 'DELETE') return json(await swapPicture('', db => {
      const x = db.customers.find(c => c.id === old[1])?.cuts?.find(c => c.id === old[2])
      check(x && mine(x.barberId), 404, 'notFound')
      return { gone: dropCut(db, old[1], old[2]), out: { ok: true } }
    }))
    const cut = path.match(/^staff\/bookings\/(\w+)\/cut$/)
    if (cut && req.method === 'POST') {
      const fit = (db: Database) => {
        const b = db.bookings.find(x => x.id === cut[1] && mine(x.barberId)), c = b && db.customers.find(x => x.id === b.customerId)
        check(b && c, 404, 'notFound'); check(b.status === 'inChair' || b.status === 'done', 409, 'notActive')
        return { b, c }
      }
      fit(first.db)
      check(body.data, 400, 'image')
      return json(await swapPicture(body.data, (db, id) => {
        const { b, c } = fit(db), had = c.cuts ?? [], all = [{ id, bookingId: b.id, date: b.date, barberId: b.barberId, name: b.name, styleId: b.cut?.id ?? '', fade: b.cut?.fade ?? '' as const, serviceIds: b.items.map(x => x.id) }, ...had.filter(x => x.bookingId !== b.id)]
        c.cuts = all.slice(0, CUTS)
        return { gone: had.filter(x => !c.cuts!.includes(x)).map(x => x.id), out: { ok: true } }
      }), 201)
    }
    const one = path.match(/^staff\/bookings\/(\w+)$/)
    if (one && req.method === 'POST') return json(await commit(site(url), (db, say, raw) => {
      const b = db.bookings.find(x => x.id === one[1] && mine(x.barberId))
      check(b, 404, 'notFound')
      actOnBooking(db, b, body, owner, say, raw)
      return { booking: b }
    }))

    if (route === 'PUT staff/schedule') return json(await preview(commit(site(url), (db, say) => {
      const today = at(db).date
      if (body.shop) {
        check(owner, 403, 'ownerOnly')
        return reschedule(db, body, () => { if ('hours' in body) db.settings.hours = cleanHours(body.hours) ?? db.settings.hours; if ('dates' in body) db.settings.dates = cleanDates(body.dates, today, true) }, say)
      }
      const b = db.barbers.find(x => x.id === (owner ? str(body.barberId, 20) : session.barberId))
      check(b, 404, 'notFound'); check(owner || b.ownsHours, 403, 'ownerOnly')
      const result = reschedule(db, body, () => {
        if ('hours' in body) b.hours = cleanHours(body.hours)
        if ('dates' in body) b.dates = cleanDates(body.dates, today)
        if ('otherWeek' in body) { b.otherWeek = cleanHours(body.otherWeek); b.otherFrom = b.otherWeek && isDate(body.otherFrom) ? body.otherFrom : b.otherWeek ? today : '' }
        b.gap = int(body.gap, 0, 60, b.gap)
        if (typeof body.paused === 'boolean') b.paused = body.paused
      }, say)
      return { ...result, barber: safe(b) }
    })))
    if (route === 'PUT staff/me') return json(await transact(store, db => {
      const b = db.barbers.find(x => x.id === session.barberId)
      check(b, 404, 'notFound')
      applyTexts(b, body, 'specialty', 60); applyTexts(b, body, 'bio', 400)
      if ('photo' in body) b.photo = ownImage(body.photo, b.photo)
      if ('serviceIds' in body) b.serviceIds = someServices(db, body.serviceIds)
      if (typeof body.weddings === 'boolean') b.weddings = body.weddings
      return safe(b)
    }))
    if (route === 'PUT staff/pin') {
      const b = first.db.barbers.find(x => x.id === session.barberId)
      check(b, 404, 'notFound'); check(/^\d{6,12}$/.test(str(body.pin, 20)), 400, 'pinShort')
      check((await allowAttempt(store, 'login', 'change-pin-' + b.id, 5, 900e3, clock())).ok, 429, 'locked'); check(await pinMatches(str(body.current, 20), b.pinHash), 403, 'wrongPin')
      const hash = await hashPin(str(body.pin, 20))
      return json({ token: await transact(store, db => { const x = db.barbers.find(y => y.id === b.id && y.pinVersion === b.pinVersion); check(x, 401, 'signIn'); x.pinHash = hash; x.pinVersion++; return signToken(db, x.id, clock()) }) })
    }
    if (route === 'POST staff/images') return json({ url: await keepImage(body.data) }, 201)
    if (route === 'POST staff/photos') return json(await transact(store, db => addPhoto(db, body.image, owner ? str(body.barberId, 20) : session.barberId)), 201)
    const picture = path.match(/^staff\/photos\/(\w+)$/)
    if (picture && req.method === 'DELETE') { await dropPhoto(picture[1], p => mine(p.barberId)); return json({ ok: true }) }

    const wedding = path.match(/^staff\/weddings\/(\w+)$/)
    if (wedding && req.method === 'POST') return json(await commit(site(url), (db, say) => {
      const w = db.weddings.find(x => x.id === wedding[1])
      check(w && answers(db, session, w), 404, 'notFound'); check(w.status === 'new' || w.status === 'offered', 409, 'notActive')
      if (body.action === 'decline') { w.status = 'declined'; return { wedding: w } }
      check(body.action === 'offer', 400, 'action')
      const start = int(body.start, 0, 1439, -1), end = int(body.end, 1, 1440, -1), barberIds = owner ? ids(body.barberIds) : [session.barberId], t = body.trial
      check(start >= 0 && end > start, 400, 'hours'); check(barberIds.length && barberIds.every(id => db.barbers.some(b => b.id === id && b.active)), 400, 'barber')
      check(!t || (isDate(t.date) && t.date >= at(db).date && t.date < w.date), 400, 'time')
      const price = int(body.price, 0, 1_000_000, w.estimate)
      w.offer = { price, deposit: int(body.deposit, 0, price, 0), start, end, barberIds, note: str(body.note, 300), trial: t ? { date: t.date, start: int(t.start, 0, 1410, 600) } : null } satisfies Offer
      w.status = 'offered'; say('offer', { customerId: normalizePhone(w.phone, db.settings.countryCode), name: w.name, lang: w.lang, date: w.date, code: w.code, push: w.push })
      return { wedding: w }
    }))

    if (route === 'POST staff/blocks') return json(await preview(commit(site(url), (db, say) => {
      check(isDate(body.date), 400, 'time')
      const start = int(body.start, 0, LATEST - 1, 0), end = int(body.end, 1, LATEST, 1440)
      check(end > start, 400, 'hours')
      const days = isDate(body.until) ? daysBetween(body.date, body.until) + 1 : 1, barberId = owner ? str(body.barberId, 20) : session.barberId
      check(days > 0, 400, 'time'); check(days <= 31, 400, 'tooLong'); check(!barberId || db.barbers.some(b => b.id === barberId), 400, 'barber')
      const range = days > 1 ? newId() : undefined, blocks = Array.from({ length: days }, (_, i): Block => ({ id: newId(), barberId, date: addDays(body.date, i), start, end, reason: str(body.reason, 60), range }))
      if (body.ask || body.then) return { block: blocks[0], ...reschedule(db, body, () => { db.blocks.push(...blocks) }, say) }
      db.blocks.push(...blocks)
      return { block: blocks[0], affected: db.bookings.filter(b => b.status === 'booked' && (!barberId || b.barberId === barberId) && blocks.some(x => x.date === b.date && overlaps(b, blocked(x)))).length }
    })), 201)
    const block = path.match(/^staff\/blocks\/(\w+)$/)
    if (block && req.method === 'DELETE') return json(await commit(site(url), (db, say, raw) => {
      const found = db.blocks.filter(b => (b.id === block[1] || b.range === block[1]) && mine(b.barberId) && !b.wedding) // a day, or a whole time off
      check(found.length, 404, 'notFound')
      db.blocks = db.blocks.filter(b => !found.includes(b)); for (const b of found) chairOpened(db, freedBy(b), say, raw)
      return { ok: true }
    }))

    if (route === 'POST staff/queue') return json(await transact(store, db => ({ entry: joinQueue(db, owner ? body : { ...body, barberId: body.barberId === 'any' ? 'any' : session.barberId }, false) })), 201)
    const spot = path.match(/^staff\/queue\/(\w+)$/)
    if (spot && req.method === 'POST') return json(await commit(site(url), (db, say, raw) => {
      const e = inLine(db, at(db).date).find(x => x.id === spot[1])
      check(e, 404, 'notFound')
      const customerId = normalizePhone(e.phone, db.settings.countryCode)
      if (body.action === 'remove') { e.status = 'left'; nextUp(db, raw); return { ok: true } }
      if (body.action === 'call') { e.status = 'called'; if (customerId) say('queue', { customerId, name: e.name, lang: e.lang, push: e.push }); return { ok: true } }
      check(body.action === 'seat', 400, 'action')
      const barberId = owner ? str(body.barberId, 20) : session.barberId, now = at(db)
      check(db.barbers.some(b => b.id === barberId && b.active), 400, 'barber')
      check(!db.bookings.some(b => b.barberId === barberId && b.date === now.date && b.status === 'inChair'), 409, 'chairBusy')
      e.status = 'served'; nextUp(db, raw)
      return { booking: newBooking(db, { name: e.name, phone: e.phone, customerId }, { items: pickItems(db, e.serviceIds, true, barberId), barberId, date: now.date, start: now.minute, source: 'queue', status: 'inChair', lang: e.lang }) }
    }))

    if (route === 'POST staff/sales') return json(await transact(store, db => {
      const sale = sell(db, body.products, { method: payMethod(body.method), barberId: owner ? '' : session.barberId, bookingId: '' })
      return { sale: owner ? sale : forBarber(sale) }
    }), 201)
    const sale = path.match(/^staff\/sales\/(\w+)$/)
    if (sale && req.method === 'DELETE') return json(await transact(store, db => {
      const x = db.sales.find(x => x.id === sale[1] && mine(x.barberId))
      check(x, 404, 'notFound'); check(!x.bookingId, 409, 'undoVisit')
      unsell(db, x)
      return { ok: true }
    }))
    if (route === 'POST staff/gifts') return json(await transact(store, db => {
      const amount = int(body.amount, 0, 100000, 0)
      check(amount > 0, 400, 'amount')
      const s = 'serviceId' in body ? db.services.find(x => x.id === body.serviceId) : undefined, pack = s?.pack
      check(!('serviceId' in body) || pack, 400, 'service'); check(!pack || pack.price === amount, 409, 'priceChanged')
      const customerId = normalizePhone(str(body.phone, 30), db.settings.countryCode)
      let code = randomCode(8)
      while (db.giftCards.some(g => g.code === code)) code = randomCode(8)
      const card: GiftCard = { id: newId(), code, amount, balance: amount, name: plainName(body.name), method: payMethod(body.method), date: at(db).date, createdAt: clock().toISOString(), barberId: owner ? '' : session.barberId, ...(customerId && { customerId }), ...(s && pack && { pass: { serviceId: s.id, name: s.name, nameAr: s.nameAr, nameHe: s.nameHe, visits: pack.visits, left: pack.visits } }) }
      db.giftCards.push(card)
      return { card }
    }), 201)
    const gift = path.match(/^staff\/gifts\/([\w-]+)$/)
    if (gift && req.method === 'GET') { const { code, amount, balance, name, pass } = giftByCode(first.db, gift[1]); return json({ code, amount, balance, name, pass }) }

    if (route === 'POST staff/message') { let m: Outgoing | undefined; await commit(site(url), (db, _say, raw) => {
      const b = db.bookings.find(x => x.id === body.bookingId && mine(x.barberId)), c = b ?? (owner ? db.customers.find(x => x.id === body.customerId) : undefined), text = str(body.text, 500)
      check(c, 404, 'notFound'); check(text, 400, 'text')
      const customerId = b ? b.customerId : (c as Customer).id
      check(customerId, 400, 'phone')
      raw(m = { customerId, name: c.name, kind: 'manual', devices: b?.push, text: fill(db, text, { ...(b ?? {}), name: c.name, lang: b?.lang ?? 'en' }, db.settings.bookingUrl || site(url)) })
    }); return json({ sent: sms.on || !!m?.pushed }) }
    throw new HttpError(404, 'notFound')
  }

  function actOnBooking(db: Database, b: Booking, v: any, owner: boolean, say: (kind: TemplateKey, to: WaitTo) => void, raw: (m: Outgoing) => void) {
    const c = db.customers.find(x => x.id === b.customerId), every = db.settings.loyaltyEvery, action = v.action
    if (action === 'note') { b.note = str(v.note, 200); return }
    if (action === 'undo') {
      check(b.status === 'inChair' || b.status === 'done' || b.status === 'noshow', 409, 'notActive')
      if (b.status !== 'inChair') check(!busy(db, b.barberId, b.date, { ignore: [b.id] }).some(t => overlaps(t, b)), 409, 'taken')
      if (b.status === 'done' && c && b.payment) { c.visits--; c.spent -= b.payment.amount; c.stamps = Math.max(0, c.stamps + (b.payment.free ? b.payment.stamps ?? every : -1)) }
      if (b.status === 'noshow' && c) { c.noShows--; if (c.forgiven) c.forgiven = Math.min(c.forgiven, c.noShows) }
      const used = c?.rewards?.find(r => r.used === b.id), host = b.friend && db.customers.find(x => x.friendCode === b.friend!.code)
      if (used) delete used.used
      // What the friend brought goes too, unless it has been spent by now.
      if (host) host.rewards = host.rewards?.filter(r => r.id !== b.id || r.used)
      const g = b.payment?.gift && db.giftCards.find(x => x.code === b.payment!.gift!.code)
      if (g) { g.balance += b.payment!.gift!.amount; if (g.pass && b.payment!.gift!.visit) g.pass.left++ }
      for (const x of db.sales.filter(x => x.bookingId === b.id)) unsell(db, x)
      b.status = 'booked'; b.payment = null
      return
    }
    if (action === 'start') {
      check(b.status === 'booked', 409, 'notActive')
      check(!db.bookings.some(x => x.barberId === b.barberId && x.date === b.date && x.status === 'inChair'), 409, 'chairBusy')
      b.status = 'inChair'
      return
    }
    if (action === 'deposit') {
      const amount = int(v.amount, 0, 1_000_000, 0)
      check(b.status === 'booked' && !b.deposit, 409, 'notActive'); check(amount > 0 && amount <= b.price, 400, 'amount')
      b.deposit = { amount, method: payMethod(v.method), date: at(db).date }
      if (b.due && b.push?.length) raw({ ...pushOnly(db, 'deposit', b, 24 * 3600), bookingId: b.id, url: '/my?code=' + b.code })
      return
    }
    // Given back or let go, it is not asked for again.
    if (action === 'refund') { check(b.deposit && b.status !== 'done', 409, 'notActive'); delete b.deposit; delete b.due; return }
    if (action === 'waive') { check(b.due && !b.deposit, 409, 'notActive'); delete b.due; delete b.saidPaid; return }
    check(b.status === 'booked' || b.status === 'inChair', 409, 'notActive')
    if (action === 'finish') {
      const free = !!v.payment?.free, method = payMethod(v.payment?.method), reward = v.payment?.reward ? rewardsOf(c)[0] : undefined
      check(!v.payment?.reward || (reward && !free), 409, 'noReward')
      check(!free || (c && !b.deposit && every > 0 && c.stamps >= every), 409, 'noFreeCut')
      b.payment = { amount: free ? 0 : int(v.payment?.amount, b.deposit?.amount ?? 0, 1_000_000, b.price), tip: int(v.payment?.tip, 0, 100000, 0), method, free, ...(free ? { stamps: every } : {}) }
      if (reward) {
        const off = Math.min(reward.amount, b.payment.amount - (b.deposit?.amount ?? 0))
        check(off > 0, 409, 'noReward')
        b.payment.amount -= off; b.payment.reward = off; reward.used = b.id
      }
      if (v.payment?.giftCode && b.payment.amount) {
        const g = giftByCode(db, v.payment.giftCode), item = g.pass && b.items.find(i => i.id === g.pass!.serviceId)
        if (g.pass) {
          check(!reward, 409, 'noReward'); check(item, 409, 'passService'); check(g.pass.left > 0, 409, 'giftCode'); check(!b.deposit, 409, 'passDeposit')
          b.payment.amount = Math.max(0, b.price - item.price) + visitWorth(g)
        }
        const amount = g.pass ? visitWorth(g) : Math.min(g.balance, b.payment.amount - (b.deposit?.amount ?? 0))
        check(amount > 0, 409, 'giftCode'); check(typeof v.payment.giftAmount !== 'number' || v.payment.giftAmount === amount, 409, 'giftChanged')
        g.balance -= amount; b.payment.gift = { code: g.code, amount, ...(g.pass && { visit: true }) }
        if (g.pass) g.pass.left--
      }
      if (Array.isArray(v.products) && v.products.length) sell(db, v.products, { method, barberId: b.barberId, bookingId: b.id })
      b.status = 'done'
      if (c) { c.visits++; c.spent += b.payment.amount; c.stamps += free ? -every : 1; c.lastAt = b.date }
      thank(db, b, raw)
      return
    }
    check(b.status === 'booked', 409, 'notActive')
    const freed = freedBy(b)
    if (action === 'noshow') { b.status = 'noshow'; if (c) c.noShows++ }
    else if (action === 'cancel') {
      const later = v.later && b.series ? db.bookings.filter(x => x.series === b.series && x.date > b.date && x.status === 'booked') : []
      b.status = 'cancelled'; b.cancelledBy = 'staff'; release(db, b); if (b.customerId) say('cancelled', { ...b, andLater: later.length > 0 })
      for (const x of later) { x.status = 'cancelled'; x.cancelledBy = 'staff'; chairOpened(db, freedBy(x), say, raw) }
    }
    else if (action === 'move') {
      const barberId = owner ? str(v.barberId, 20) || b.barberId : b.barberId, start = int(v.start, 0, LATEST - 5, -1), end = start + b.end - b.start
      check(isDate(v.date) && start >= 0, 400, 'time'); check(db.barbers.some(x => x.id === barberId && x.active), 400, 'barber')
      check(!busy(db, barberId, v.date, { ignore: [b.id] }).some(t => overlaps(t, { start, end })), 409, 'taken')
      // The other barbers of a wedding move with it, or nobody does.
      const team = b.wedding ? db.blocks.filter(x => x.wedding === b.wedding) : []
      check(team.every(x => x.barberId !== barberId && !busy({ ...db, blocks: db.blocks.filter(y => y !== x) }, x.barberId, v.date).some(t => overlaps(t, { start, end }))), 409, 'taken')
      for (const x of team) Object.assign(x, { date: v.date, start, end })
      if (b.wedding) { const w = db.weddings.find(x => x.id === b.wedding); if (w) { w.date = v.date; if (w.offer) Object.assign(w.offer, { start, end }) } }
      Object.assign(b, { barberId, date: v.date, start, end, reminded: false, reminderTries: 0, eve: false, earlier: undefined, late: undefined, told: undefined }); if (b.customerId) say('moved', b)
    } else check(false, 400, 'action')
    chairOpened(db, freed, say, raw, [b.id])
  }

  /** People who booked this barber themselves or sat in their chair. A booking the barber only typed in does not open someone's record. */
  const clientsOf = (db: Database, barberId: string) => new Set(db.bookings.filter(b => b.barberId === barberId && b.customerId && (b.source !== 'staff' || b.status === 'inChair' || b.status === 'done')).map(b => b.customerId))

  /** What came into the till that day: visits less what a gift card covered, tips, products, and gift cards sold. */
  const takenOn = (db: Database, date: string, barberId: string) => {
    const mine = <T extends { date: string; barberId?: string }>(l: T[]) => l.filter(x => x.date === date && (!barberId || x.barberId === barberId))
    return mine(db.bookings).reduce((n, b) => n + (b.status === 'done' && b.payment ? b.payment.amount - (b.payment.gift?.amount ?? 0) - (b.deposit?.amount ?? 0) + b.payment.tip : 0), 0) + db.bookings.reduce((n, b) => n + (b.deposit?.date === date && (!barberId || b.barberId === barberId) ? b.deposit.amount : 0), 0) + [...mine(db.sales), ...mine(db.giftCards)].reduce((n, x) => n + x.amount, 0)
      - (barberId ? 0 : db.giftCards.flatMap(g => g.refunds ?? []).reduce((n, x) => n + (x.date === date ? x.amount : 0), 0))
  }
  function state(db: Database, session: Session, from: string | null): StaffState {
    const now = at(db), owner = session.role === 'owner', since = isDate(from) && from < addDays(now.date, -7) ? from : addDays(now.date, -7)
    const own = db.bookings.filter(b => owner || b.barberId === session.barberId), people = clientsOf(db, session.barberId)
    return {
      session, settings: db.settings, services: db.services,
      barbers: db.barbers.map(safe).map(b => owner || b.id === session.barberId ? b : { ...b, commission: 0, goal: undefined }),
      bookings: own.filter(b => b.date >= since), blocks: db.blocks.filter(b => b.date >= since && (owner || !b.barberId || b.barberId === session.barberId)),
      queue: inLine(db, now.date), waitlist: db.waitlist.filter(w => w.date >= now.date && (owner || w.barberId === 'any' || w.barberId === session.barberId)),
      customers: owner ? db.customers : db.customers.filter(c => people.has(c.id)).map(c => ({ ...c, spent: 0 })), // takings stay with the owner
      reviews: owner ? db.reviews : db.reviews.filter(r => r.barberId === session.barberId && r.status === 'shown'),
      messages: owner ? db.messages : [], photos: db.photos, today: now.date, now: now.minute, smsOn: sms.on,
      taken: takenOn(db, now.date, owner ? '' : session.barberId), styles: db.styles, products: owner ? db.products : db.products.map(p => ({ ...p, cost: 0 })), sales: db.sales.filter(x => x.date >= since && (owner || x.barberId === session.barberId)).map(x => owner ? x : forBarber(x)),
      live, plan: owner ? plan : null, guide: owner ? guideFor(db) : null, packages: db.packages, weddings: db.weddings.filter(w => answers(db, session, w)),
      passes: db.giftCards.flatMap(g => g.pass?.left && g.customerId && (owner || people.has(g.customerId)) ? [{ code: g.code, customerId: g.customerId, serviceId: g.pass.serviceId, visits: g.pass.visits, left: g.pass.left }] : []),
      giftCards: owner ? db.giftCards : [], expenses: owner ? db.expenses.filter(e => e.date >= addDays(now.date, -100)) : [],
      closings: owner ? (db.closings ?? []).filter(c => c.date >= addDays(now.date, -100)).map(c => ({ ...c, changed: c.date >= addDays(now.date, -7) && changedSince(db, c) })) : [], toClose: owner ? toClose(db, now) : '',
      goals: db.barbers.flatMap(b => b.active && (owner || b.id === session.barberId) ? goalOf(db, b, now.date) ?? [] : []),
    }
  }

  const safe = ({ pinHash, ...b }: Barber) => ({ ...b, hasPin: !!pinHash })
  /** Only what differs from the shop is kept. */
  const ownWork = (db: Database, v: any): NonNullable<Barber['own']> => Object.fromEntries(db.services.flatMap(s => {
    const price = within(v[s.id]?.price, 0, 100000), duration = within(v[s.id]?.duration, 5, 480)
    return price === undefined && duration === undefined ? [] : [[s.id, { ...(price !== undefined && { price }), ...(duration !== undefined && { duration }) }]]
  }))
  const someServices = (db: Database, v: unknown) => Array.isArray(v) ? v.filter((x: unknown): x is string => db.services.some(s => s.id === x)) : null

  const imageOf = (data: unknown, most: number) => {
    const start = { png: 'iVBORw0KGgo', jpeg: '/9j/', webp: 'UklGR' } as Record<string, string>, m = /^data:(image\/(png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(typeof data === 'string' ? data : '')
    check(m && m[3].length < most && m[3].startsWith(start[m[2]]), 400, 'image')
    return m
  }
  /** Saves a picture of a person, points the data at it, and takes the ones it replaces out of the store. Without a picture it only does the last two. */
  async function swapPicture<T>(data: unknown, change: (db: Database, id: string) => { gone: string[]; out: T }): Promise<T> {
    let id = ''
    if (data) {
      const m = imageOf(data, PICTURE)
      check((await allowAttempt(store, 'pictures', 'shop', live ? 300 : 20, 864e5, clock())).ok, 429, 'slowDown')
      await store.set('pic/' + (id = newId()), { type: m[1], data: m[3] }, null)
    }
    const r = await transact(store, db => change(db, id)).catch(async e => { if (id) await store.delete('pic/' + id); throw e })
    // The change is saved by now. One that would not go is taken by the night.
    for (const x of r.gone) await store.delete('pic/' + x).catch(e => console.error('Picture not deleted', e))
    return r.out
  }
  const picture = async (id = '') => { const p = id && (await store.get<{ type: string; data: string }>('pic/' + id))?.value; return p ? `data:${p.type};base64,${p.data}` : '' }
  async function showPictures(db: Database, customerId: string, wanted?: string): Promise<Pictures> {
    const cuts = customerId ? db.customers.find(c => c.id === customerId)?.cuts ?? [] : [], [first, ...rest] = await Promise.all([picture(wanted), ...cuts.map(c => picture(c.id))])
    return { wanted: first, cuts: cuts.map(({ bookingId: _b, ...c }, k) => ({ ...c, image: rest[k] })).filter(c => c.image) }
  }
  function dropCut(db: Database, customerId: string, id: unknown): string[] {
    const c = db.customers.find(x => x.id === customerId), gone = c?.cuts?.find(x => x.id === id)
    check(c && gone, 404, 'notFound'); c.cuts = c.cuts!.filter(x => x !== gone)
    return [gone.id]
  }

  async function keepImage(data: unknown): Promise<string> {
    const m = imageOf(data, 1_600_000)
    if (inlineImages) return m[0]
    check((await allowAttempt(store, 'images', 'shop', live ? 200 : 40, 864e5, clock())).ok, 429, 'slowDown')
    const id = newId(); await store.set('img/' + id, { type: m[1], data: m[3] }, null)
    return pictures + id
  }
  /** Only pictures uploaded to this shop, or the one already saved on this thing. */
  const ownImage = (v: unknown, kept = '') => { const s = typeof v === 'string' ? v : ''; return s === kept || (s.startsWith(pictures) && /^[a-z0-9]+$/.test(s.slice(pictures.length))) || (inlineImages && s.startsWith('data:image/')) ? s : '' }
  function addPhoto(db: Database, v: unknown, barberId: string) {
    const image = ownImage(v)
    check(image, 400, 'image'); check(db.photos.length < 120 && db.photos.filter(p => p.barberId === barberId).length < 40, 409, 'tooManyPhotos')
    const p = { id: newId(), image, barberId, createdAt: clock().toISOString() }
    db.photos.unshift(p)
    return p
  }
  async function dropPhoto(id: string, may: (p: { barberId: string }) => boolean) {
    const gone = await transact(store, db => { const p = db.photos.find(x => x.id === id && may(x)); check(p, 404, 'notFound'); db.photos = db.photos.filter(x => x !== p); return p })
    if (gone.image.startsWith(pictures)) await store.delete('img/' + gone.image.slice(pictures.length))
  }

  /** Puts back what the shop no longer has, from a file it made itself. The file was on somebody's computer, so every line is read as if a stranger wrote it. What is here now is never changed. */
  async function bringBack(body: any, change: <T>(fn: (db: Database) => T | Promise<T>) => Promise<T>): Promise<Restored> {
    const list = (k: Kind): any[] => Array.isArray(body[k]) ? body[k].map((x: unknown) => x && typeof x === 'object' ? x : {}) : []
    check(KINDS.reduce((n, k) => n + list(k).length, 0) <= 500, 413, 'tooBig')
    const fine = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{1,40}$/.test(v) && !(v in {}), sum = (v: unknown, most = 1_000_000) => { const n = within(v, 0, most); check(n !== undefined, 400, 'amount'); return n }, when = (v: unknown) => typeof v === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(v) ? v : ''
    const named = (x: any, max = 60) => { const id = x.id; check(fine(id) && str(x.name, max), 400, 'name'); return { id, name: str(x.name, max), nameAr: str(x.nameAr, max), nameHe: str(x.nameHe, max) } }
    const goods = (v: any) => { check(Array.isArray(v) && v.length <= 24, 400, 'name'); return v }, money = (v: any): { amount: number; method: PayMethod } => ({ amount: sum(v.amount), method: payMethod(v.method) })
    const kept = new Set<string>()
    for (const x of [...list('barbers'), ...list('products'), ...list('styles')]) { const p = ownImage(x.photo); if (p && (inlineImages || await store.get('img/' + p.slice(pictures.length)))) kept.add(p) }
    const photo = (v: unknown) => typeof v === 'string' && kept.has(v) ? v : ''
    const visit = (db: Database, x: any): Booking => {
      const start = sum(x.start, LATEST), end = sum(x.end, LATEST + 600), customerId = normalizePhone(str(x.phone, 30), db.settings.countryCode), known = !customerId || db.customers.some(c => c.id === customerId), p = x.payment
      check(fine(x.id) && isDate(x.date) && end > start && (!x.barberId || fine(x.barberId)) && ['booked', 'inChair', 'done', 'noshow', 'cancelled'].includes(x.status), 400, 'time')
      let code = randomCode(); while (db.bookings.some(b => b.code === code)) code = randomCode()
      return {
        id: x.id, code, ...(known ? { customerId, name: plainName(x.name) || '–', phone: str(x.phone, 30), note: str(x.note, 300) } : { customerId: '', name: '–', phone: '', note: '' }), lang: langOf(x.lang),
        items: goods(x.items).map((i: any) => ({ ...named(i), price: sum(i.price), duration: sum(i.duration, 720), ...(within(i.full, 0, 1_000_000) && { full: sum(i.full) }) })), barberId: x.barberId || '', date: x.date, start, end, price: sum(x.price),
        status: x.status === 'inChair' ? 'booked' : x.status, source: x.source === 'staff' || x.source === 'queue' ? x.source : 'online', createdAt: when(x.createdAt), reminded: false, reviewed: false, cancelledBy: x.cancelledBy === 'customer' || x.cancelledBy === 'staff' ? x.cancelledBy : '', cut: null,
        payment: p ? { ...money(p), tip: sum(p.tip), free: p.free === true, ...(within(p.stamps, 1, 100) && { stamps: sum(p.stamps) }), ...(fine(p.gift?.code) && { gift: { code: p.gift.code, amount: sum(p.gift.amount), ...(p.gift.visit === true && { visit: true }) } }), ...(within(p.reward, 1, 1_000_000) && { reward: sum(p.reward) }) } : null,
        ...(x.deposit && { deposit: { ...money(x.deposit), date: isDate(x.deposit.date) ? x.deposit.date : x.date } }), ...(fine(x.group) && { group: x.group }), ...(fine(x.series) && { series: x.series }),
      }
    }
    const sold = (x: any): Sale => { check(fine(x.id) && isDate(x.date), 400, 'time'); return { id: x.id, date: x.date, createdAt: when(x.createdAt), items: goods(x.items).map((i: any) => ({ ...named(i), price: sum(i.price), cost: sum(i.cost), qty: sum(i.qty, 1000) })), ...money(x), barberId: fine(x.barberId) ? x.barberId : '', bookingId: fine(x.bookingId) ? x.bookingId : '' } }
    const nameless = (b: Booking) => !b.customerId && b.name === '–' && !b.phone
    let old: Booking[] = [], oldSales: Sale[] = []
    const out = await change(db => {
      const r: Restored = { added: 0, taken: 0, other: 0 }, now = at(db), edge = addDays(now.date, -KEEP_DAYS); old = []; oldSales = []
      /** One line at a time: what makes no sense is counted and left out, and the rest goes on. */
      const each = (k: Kind, one: (x: any) => boolean | void) => { for (const x of list(k)) { try { if (one(x) !== false) r.added++ } catch (e) { if (e instanceof HttpError && e.message === 'taken') r.taken++; else r.other++ } } }
      const put = <T extends { id: string }>(k: Kind, to: T[], most: number, make: (x: any) => T) => each(k, x => { if (to.some(y => y.id === x.id)) return false; const made = make(x); check(to.length < most, 409, 'tooMany'); to.push(made) })
      put('services', db.services, 300, x => { const visits = within(x.pack?.visits, 2, 20), price = within(x.pack?.price, 1, 1_000_000), duration = sum(x.duration, 480); check(duration >= 5, 400, 'time'); return { ...named(x), duration, price: sum(x.price), active: x.active === true, ...(visits && price && { pack: { visits, price } }) } })
      put('barbers', db.barbers, 60, x => {
        const texts = (k: string, max: number) => ({ [k]: str(x[k], max), [k + 'Ar']: str(x[k + 'Ar'], max), [k + 'He']: str(x[k + 'He'], max) }), goal = within(x.goal, 1, 1_000_000), own = x.own && typeof x.own === 'object' ? ownWork(db, x.own) : null
        return { ...newBarber(), ...named(x, 40), ...texts('specialty', 60), ...texts('bio', 400), photo: photo(x.photo), active: x.active === true && (!plan?.barbers || db.barbers.filter(b => b.active).length < plan.barbers), commission: int(x.commission, 0, 100, 50), hours: cleanHours(x.hours), serviceIds: someServices(db, x.serviceIds), dates: cleanDates(x.dates, now.date), otherWeek: cleanHours(x.otherWeek), otherFrom: isDate(x.otherFrom) ? x.otherFrom : '', gap: int(x.gap, 0, 60, 0), paused: x.paused === true, ownsHours: x.ownsHours === true, anyHours: x.anyHours === true, weddings: x.weddings === true, ...(goal && { goal }), ...(own && { own }) } as Barber
      })
      each('customers', x => {
        const id = normalizePhone(str(x.phone, 30), db.settings.countryCode), name = plainName(x.name); check(id && name, 400, 'phone')
        if (db.customers.some(c => c.id === id)) return false
        const code = str(x.friendCode, 10), rewards = (Array.isArray(x.rewards) ? x.rewards : []).filter((w: any) => fine(w?.id) && isDate(w.date) && within(w.amount, 1, 100000)).slice(0, 200).map((w: any) => ({ id: w.id, amount: sum(w.amount), date: w.date, ...(fine(w.used) && { used: w.used }) })), forgiven = within(x.forgiven, 1, 1000)
        db.customers.push({ id, name, phone: str(x.phone, 30), note: str(x.note, 500), visits: sum(x.visits), noShows: sum(x.noShows), spent: sum(x.spent, 1e9), stamps: sum(x.stamps), firstAt: when(x.firstAt), lastAt: when(x.lastAt) || (isDate(x.lastAt) ? x.lastAt : ''), blocked: x.blocked === true, ...(forgiven && { forgiven }), ...(/^[A-Z0-9]{8}$/.test(code) && !db.customers.some(c => c.friendCode === code) && { friendCode: code }), ...(rewards.length && { rewards }) })
      })
      put('products', db.products, 100, x => ({ ...named(x), price: sum(x.price), cost: sum(x.cost), stock: sum(x.stock), lowAt: sum(x.lowAt), photo: photo(x.photo), active: x.active === true }))
      put('styles', db.styles, 40, x => ({ ...named(x, 40), art: arts.includes(x.art) ? x.art : 'fade', photo: photo(x.photo), serviceId: fine(x.serviceId) ? x.serviceId : '', active: x.active === true })); tidyStyles(db)
      put('packages', db.packages, 20, x => ({ ...named(x), text: str(x.text, 300), textAr: str(x.textAr, 300), textHe: str(x.textHe, 300), price: sum(x.price), people: Math.max(1, sum(x.people, 30)), extra: sum(x.extra), minutes: Math.max(10, sum(x.minutes, 720)), extraMinutes: sum(x.extraMinutes, 240), travel: sum(x.travel), deposit: sum(x.deposit), place: x.place === 'away' || x.place === 'both' ? x.place : 'shop', active: x.active === true }))
      each('giftCards', x => {
        const have = db.giftCards.find(g => g.id === x.id), customerId = fine(x.customerId) && db.customers.some(c => c.id === x.customerId) ? x.customerId as string : ''
        // A card whose client was deleted lost its name. It gets it back with the client.
        if (have) { if (have.customerId || have.name || !customerId) return false; have.customerId = customerId; have.name = plainName(x.name); return false }
        const amount = sum(x.amount), balance = sum(x.balance), code = str(x.code, 12), visits = within(x.pass?.visits, 1, 100), left = within(x.pass?.left, 0, visits ?? 0)
        check(fine(x.id) && isDate(x.date) && amount > 0 && balance <= amount && /^[A-Z0-9]{6,12}$/.test(code) && !db.giftCards.some(g => g.code === code) && (!x.pass || (visits && left !== undefined && fine(x.pass.serviceId))), 400, 'amount')
        db.giftCards.push({ id: x.id, code, amount, balance, name: x.customerId && !customerId ? '' : plainName(x.name), method: payMethod(x.method), date: x.date, createdAt: when(x.createdAt), ...(typeof x.barberId === 'string' && { barberId: fine(x.barberId) ? x.barberId : '' }), ...(customerId && { customerId }), ...(x.pass && { pass: { serviceId: x.pass.serviceId, name: str(x.pass.name, 60), nameAr: str(x.pass.nameAr, 60), nameHe: str(x.pass.nameHe, 60), visits: visits!, left: left! } }), ...(Array.isArray(x.refunds) && { refunds: x.refunds.slice(0, 50).map((f: any) => { check(isDate(f?.date), 400, 'time'); return { date: f.date, ...money(f) } }) }) })
      })
      each('bookings', x => {
        const b = visit(db, x), have = db.bookings.find(y => y.id === b.id)
        if (have) { if (nameless(have) && b.customerId) Object.assign(have, { customerId: b.customerId, name: b.name, phone: b.phone, note: b.note }); return false }
        if (b.date < edge) { old.push(b); return false }
        if (b.status === 'booked' && (b.date > now.date || (b.date === now.date && b.end > now.minute))) check(db.barbers.some(y => y.id === b.barberId) && !busy(db, b.barberId, b.date).some(t => overlaps(t, b)), 409, 'taken')
        db.bookings.push(b)
      })
      each('sales', x => {
        const s = sold(x), from = s.bookingId && db.bookings.find(b => b.id === s.bookingId)
        if (db.sales.some(y => y.id === s.id)) return false
        check(!from || from.payment, 409, 'undone') // it was taken back together with that visit
        if (s.date < edge) { oldSales.push(s); return false }
        db.sales.push(s)
      })
      put('expenses', db.expenses, 100_000, x => { check(fine(x.id) && isDate(x.date) && sum(x.amount) > 0 && str(x.label, 60), 400, 'amount'); return { id: x.id, date: x.date, amount: sum(x.amount), label: str(x.label, 60), ...(x.cash === true && { cash: true }) } })
      each('closings', x => {
        check(isDate(x.date), 400, 'time'); if (db.closings?.some(c => c.date === x.date)) return false
        const made: Closing = { date: x.date, at: when(x.at), opening: sum(x.opening), cash: sum(x.cash), tips: sum(x.tips), tipsIn: x.tipsIn === true, card: sum(x.card), transfer: sum(x.transfer), spent: sum(x.spent), out: sum(x.out), expected: Math.round(Number(x.expected)) || 0, counted: sum(x.counted), left: sum(x.left), note: str(x.note, 160) }
        db.closings = [...db.closings ?? [], made].sort((a, b) => a.date.localeCompare(b.date))
      })
      return r
    })
    /** Months that were put away have a file each. */
    const away = async <T extends { id: string; date: string }>(folder: string, lines: T[], same: (have: T, x: T) => void) => {
      for (const month of new Set(lines.map(x => x.date.slice(0, 7)))) for (let saved = false, n = 0; !saved; out.added += saved ? n : 0) {
        const found = await store.get<T[]>(folder + month), have = found?.value ?? []; n = 0
        for (const x of lines.filter(x => x.date.startsWith(month))) { const y = have.find(h => h.id === x.id); if (y) same(y, x); else { have.push(x); n++ } }
        saved = await store.set(folder + month, have, found?.etag ?? null)
      }
    }
    await away('archive/', old, (have, b) => { if (nameless(have) && b.customerId) Object.assign(have, { customerId: b.customerId, name: b.name, phone: b.phone, note: b.note }) })
    await away('sales/', oldSales, () => {})
    return out
  }

  async function ownerRoute(req: Request, path: string, url: URL, body: any, token: string): Promise<Response> {
    const route = `${req.method} ${path}`, one = path.match(/^owner\/(services|barbers|reviews|photos|customers|styles|products|expenses|gifts|packages)\/([\w-]+)$/)
    /** Re-checks the owner inside the write, so a session that was just revoked cannot slip one more change in. */
    const change = <T>(fn: (db: Database) => T | Promise<T>) => transact(store, async db => { check((await readToken(db, token, clock()))?.role === 'owner', 401, 'signIn'); return fn(db) })

    // Everything the shop has written down, to keep somewhere else. Never PINs, keys, codes of bookings or phones for notifications.
    const month = path.match(/^owner\/copy(?:\/(\d{4}-\d\d))?$/)
    if (month && req.method === 'GET') {
      const brief = ({ id, date, start, end, name, phone, items, barberId, price, status, source, note, payment, deposit, lang, createdAt, cancelledBy, group, series }: Booking): CopyBooking => ({ id, date, start, end, name, phone, items, barberId, price, status, source, note, payment, deposit, lang, createdAt, cancelledBy, group, series })
      if (month[1]) return json({ bookings: ((await store.get<Booking[]>('archive/' + month[1]))?.value ?? []).map(brief), sales: (await store.get<Sale[]>('sales/' + month[1]))?.value ?? [] } satisfies CopyMonth)
      const { db } = await loadDatabase(store), keys = [...await store.list('archive/'), ...await store.list('sales/')]
      return json({
        customers: db.customers.map(({ name, phone, visits, noShows, spent, stamps, firstAt, lastAt, note, blocked, forgiven, friendCode, rewards }) => ({ name, phone, visits, noShows, spent, stamps, firstAt, lastAt, note, blocked, forgiven, friendCode, rewards })),
        services: db.services, barbers: db.barbers.map(({ pinHash: _p, pinVersion: _v, behind: _b, ...b }) => b), products: db.products, styles: db.styles, packages: db.packages,
        bookings: db.bookings.map(brief), sales: db.sales, giftCards: db.giftCards, expenses: db.expenses, closings: db.closings ?? [], months: [...new Set(keys.map(k => k.slice(-7)))].sort(),
      } satisfies ShopCopy)
    }
    if (route === 'POST owner/restore') return json(await bringBack(body, change))
    if (route === 'PUT owner/settings') return json(await change(db => { applySettings(db.settings, body); return db.settings }))
    if (route === 'GET owner/till') {
      const { db } = await loadDatabase(store), date = url.searchParams.get('date'), now = at(db)
      check(isDate(date) && date <= now.date && date >= addDays(now.date, -7), 400, 'time')
      return json(tillOf(db, date, now))
    }
    const counted = path.match(/^owner\/till\/(\d{4}-\d\d-\d\d)$/)
    if (counted && req.method === 'PUT') return json(await change(db => {
      const now = at(db), date = counted[1], sum = (k: string) => { const n = within(body[k], 0, 1_000_000); check(n !== undefined, 400, 'amount'); return n }
      check(isDate(date) && date <= now.date && date >= addDays(now.date, -7), 400, 'time')
      const c: Closing = { date, at: clock().toISOString(), ...moneyOf(db, date), opening: sum('opening'), out: sum('out'), tipsIn: body.tipsIn !== false, expected: 0, counted: sum('counted'), left: sum('left'), note: str(body.note, 160) }
      check(c.left <= c.counted, 400, 'tillLeft'); c.expected = expectedIn(c)
      // Someone paid while the money was being counted, so the sum on the screen is no longer the right one.
      check(body.expected === c.expected, 409, 'tillMoved')
      db.closings = [...(db.closings ?? []).filter(x => x.date !== date), c].sort((a, b) => a.date.localeCompare(b.date))
      return tillOf(db, date, now)
    }))
    if (route === 'PUT owner/guide') return json(await change(db => {
      const what = canCheck(body.step) ? body.step : db.barbers.find(b => b.id === body.barberId)?.id
      check(what, 400, 'notFound'); db.checked = [...new Set([...(db.checked ?? []), what])]
      return guideFor(db)
    }))
    if (route === 'PUT owner/pin') {
      check(/^\d{6,12}$/.test(str(body.pin, 20)), 400, 'pinShort')
      const { db } = await loadDatabase(store)
      check((await allowAttempt(store, 'login', 'change-pin', 5, 900e3, clock())).ok, 429, 'locked'); check(await pinMatches(str(body.current, 20), db.ownerPinHash), 403, 'wrongPin')
      const hash = await hashPin(str(body.pin, 20))
      return json({ token: await change(d => { d.ownerPinHash = hash; d.ownerPinVersion++; return signToken(d, 'owner', clock()) }) })
    }
    if (route === 'POST owner/broadcast') {
      const text = str(body.text, 500)
      check(isDate(body.date), 400, 'time'); check(text, 400, 'text')
      let all: Outgoing[] = []
      const { count } = await commit(site(url), (db, _say, raw) => {
        const seen = new Set<string>(); all = []
        for (const b of db.bookings.filter(x => x.date === body.date && x.status === 'booked' && x.customerId).sort((x, y) => x.start - y.start)) {
          if (seen.has(b.customerId)) continue
          seen.add(b.customerId); const m: Outgoing = { customerId: b.customerId, name: b.name, kind: 'broadcast', devices: b.push, text: fill(db, text, b, db.settings.bookingUrl || site(url)) }; all.push(m); raw(m)
        }
        return { count: seen.size }
      })
      return json({ count, sent: sms.on || (count > 0 && all.every(m => m.pushed)) })
    }
    if (route === 'POST owner/images') return json({ url: await keepImage(body.data) }, 201)
    if (route === 'POST owner/photos') return json(await change(db => addPhoto(db, body.image, str(body.barberId, 20))), 201)
    if (route === 'POST owner/expenses') return json(await change(db => {
      const e: Expense = { id: newId(), date: body.date, amount: int(body.amount, 0, 1_000_000, 0), label: str(body.label, 60), ...(body.cash === true && { cash: true }) }
      check(isDate(e.date), 400, 'time'); check(e.amount > 0, 400, 'amount'); check(e.label, 400, 'name')
      db.expenses.push(e)
      return e
    }), 201)
    const back = path.match(/^owner\/gifts\/(\w+)\/refund$/)
    // What is left on a card goes back in money. The sale stays where it was; the till is less today.
    if (back && req.method === 'POST') return json(await change(db => {
      const g = db.giftCards.find(x => x.id === back[1])
      check(g, 404, 'notFound'); check(g.balance > 0, 409, 'giftUsed'); check(body.amount === g.balance, 409, 'giftChanged')
      g.refunds = [...g.refunds ?? [], { date: at(db).date, amount: g.balance, method: payMethod(body.method) }]
      g.balance = 0; if (g.pass) g.pass.left = 0
      return { ok: true }
    }))
    check(one, 404, 'notFound')
    const [, kind, id] = one
    const drop = (list: 'expenses' | 'products' | 'styles') => change(db => { check(db[list].some(x => x.id === id), 404, 'notFound'); (db as any)[list] = db[list].filter(x => x.id !== id); return { ok: true } })
    if (req.method === 'DELETE' && (kind === 'expenses' || kind === 'products' || kind === 'styles')) return json(await drop(kind))
    if (kind === 'gifts' && req.method === 'DELETE') return json(await change(db => {
      const g = db.giftCards.find(x => x.id === id)
      check(g, 404, 'notFound'); check(g.balance === g.amount && !db.bookings.some(b => b.payment?.gift?.code === g.code), 409, 'giftUsed')
      db.giftCards = db.giftCards.filter(x => x !== g)
      return { ok: true }
    }))
    if (kind === 'products' && req.method === 'PUT') return json(await change(db => {
      let p = db.products.find(x => x.id === id)
      if (!p) { check(id === 'new', 404, 'notFound'); check(str(body.name, 60), 400, 'name'); check(db.products.length < 100, 409, 'tooManyPhotos'); db.products.push(p = { id: newId(), name: '', nameAr: '', nameHe: '', price: 0, cost: 0, stock: 0, lowAt: 2, photo: '', active: true } satisfies Product) }
      applyTexts(p, body, 'name', 60, true)
      p.price = int(body.price, 0, 100000, p.price); p.cost = int(body.cost, 0, 100000, p.cost); p.lowAt = int(body.lowAt, 0, 1000, p.lowAt)
      // Added to what is there now, so a sale made while the form was open is not lost.
      p.stock = 'addStock' in body ? Math.max(0, p.stock + int(body.addStock, -100000, 100000, 0)) : int(body.stock, 0, 100000, p.stock)
      if ('photo' in body) p.photo = ownImage(body.photo, p.photo)
      if (typeof body.active === 'boolean') p.active = body.active
      return p
    }))
    if (kind === 'styles' && req.method === 'PUT') return json(await change(db => {
      if ('serviceId' in body) check(db.services.some(s => s.id === body.serviceId), 400, 'service')
      let x = db.styles.find(x => x.id === id)
      if (!x) { check(id === 'new', 404, 'notFound'); check(str(body.name, 40), 400, 'name'); check(db.styles.length < 40, 409, 'tooManyPhotos'); db.styles.push(x = { id: newId(), name: '', nameAr: '', nameHe: '', art: 'fade', photo: '', serviceId: db.services[0].id, active: true } satisfies Style) }
      applyTexts(x, body, 'name', 40, true)
      if (arts.includes(body.art)) x.art = body.art
      if ('photo' in body) x.photo = ownImage(body.photo, x.photo)
      if ('serviceId' in body) x.serviceId = body.serviceId
      if (typeof body.active === 'boolean') x.active = body.active
      if ('position' in body) { const rest = db.styles.filter(y => y !== x); rest.splice(int(body.position, 0, rest.length, rest.length), 0, x); db.styles = rest }
      return x
    }))

    if (kind === 'services' && req.method === 'PUT') return json(await change(db => {
      let s = db.services.find(x => x.id === id)
      if (!s) { check(id === 'new', 404, 'notFound'); check(str(body.name, 60), 400, 'name'); db.services.push(s = { id: newId(), name: '', nameAr: '', nameHe: '', duration: 30, price: 0, active: true } satisfies Service) }
      applyTexts(s, body, 'name', 60, true)
      s.duration = int(body.duration, 5, 480, s.duration); s.price = int(body.price, 0, 100000, s.price)
      if (typeof body.active === 'boolean') s.active = body.active
      if ('pack' in body) {
        const visits = within(body.pack?.visits, 2, 20), price = within(body.pack?.price, 1, 1_000_000)
        check(!body.pack || (visits && price && price >= visits), 400, 'pack')
        if (body.pack) s.pack = { visits: visits!, price: price! }; else delete s.pack
      }
      return s
    }))
    if (kind === 'services' && req.method === 'DELETE') return json(await change(db => { check(db.services.length > 1, 409, 'lastOne'); check(!db.giftCards.some(g => g.pass?.serviceId === id && g.pass.left > 0), 409, 'servicePass')
      db.services = db.services.filter(s => s.id !== id); for (const b of db.barbers) if (b.own) delete b.own[id]
      tidyStyles(db); return { ok: true } }))

    if (kind === 'barbers' && req.method === 'PUT') {
      const pin = str(body.pin, 20)
      check(!pin || /^\d{6,12}$/.test(pin), 400, 'pinShort')
      const hash = pin ? await hashPin(pin) : ''
      return json(await change(db => {
        const working = () => db.barbers.filter(x => x.active).length, before = working()
        let b = db.barbers.find(x => x.id === id)
        if (!b) { check(id === 'new', 404, 'notFound'); check(str(body.name, 40), 400, 'name'); check(db.barbers.length < 60, 409, 'tooManyPhotos'); db.barbers.push(b = newBarber()) }
        applyTexts(b, body, 'name', 40, true); applyTexts(b, body, 'specialty', 60); applyTexts(b, body, 'bio', 400)
        if ('photo' in body) b.photo = ownImage(body.photo, b.photo)
        b.commission = int(body.commission, 0, 100, b.commission)
        if ('goal' in body) { const goal = within(body.goal, 1, 1_000_000); if (goal) b.goal = goal; else delete b.goal }
        if ('hours' in body) b.hours = cleanHours(body.hours)
        if ('serviceIds' in body) b.serviceIds = someServices(db, body.serviceIds)
        if (body.own && typeof body.own === 'object') b.own = ownWork(db, body.own)
        for (const k of ['ownsHours', 'anyHours', 'weddings'] as const) if (typeof body[k] === 'boolean') b[k] = body[k]
        if (typeof body.active === 'boolean' && body.active !== b.active) { b.active = body.active; if (!b.active) b.pinVersion++ }
        check(!plan?.barbers || working() <= Math.max(plan.barbers, before), 409, 'planFull')
        if (hash) { b.pinHash = hash; b.pinVersion++ }
        return safe(b)
      }))
    }
    if (kind === 'barbers' && req.method === 'DELETE') return json(await change(db => { check(!db.bookings.some(b => b.barberId === id), 409, 'hasBookings'); db.barbers = db.barbers.filter(b => b.id !== id); return { ok: true } }))
    if (kind === 'reviews' && req.method === 'PUT') return json(await change(db => { const r = db.reviews.find(x => x.id === id); check(r && ['shown', 'hidden'].includes(body.status), 404, 'notFound'); r.status = body.status; return r }))
    if (kind === 'photos' && req.method === 'DELETE') { await dropPhoto(id, () => true); return json({ ok: true }) }
    if (kind === 'packages' && req.method === 'PUT') return json(await change(db => {
      let p = db.packages.find(x => x.id === id)
      if (!p) { check(id === 'new', 404, 'notFound'); check(str(body.name, 60), 400, 'name'); check(db.packages.length < 20, 409, 'tooManyPhotos'); db.packages.push(p = { id: newId(), name: '', nameAr: '', nameHe: '', text: '', textAr: '', textHe: '', price: 0, people: 1, extra: 0, minutes: 60, extraMinutes: 30, travel: 0, deposit: 0, place: 'shop', active: true } satisfies Package) }
      applyTexts(p, body, 'name', 60, true); applyTexts(p, body, 'text', 300)
      for (const [k, min, max] of [['price', 0, 1_000_000], ['people', 1, 30], ['extra', 0, 100000], ['minutes', 10, 720], ['extraMinutes', 0, 240], ['travel', 0, 100000], ['deposit', 0, 1_000_000]] as const) if (k in body) p[k] = int(body[k], min, max, p[k])
      if (['shop', 'away', 'both'].includes(body.place)) p.place = body.place
      if (typeof body.active === 'boolean') p.active = body.active
      return p
    }))
    if (kind === 'packages' && req.method === 'DELETE') return json(await change(db => { check(db.packages.some(x => x.id === id), 404, 'notFound'); db.packages = db.packages.filter(x => x.id !== id); return { ok: true } }))
    if (kind === 'customers' && req.method === 'DELETE') {
      const months = await store.list('archive/'), theirs = new Set<string>(), seen = new Set<string>()
      const wipe = (list: Booking[]) => { for (const b of list) if (b.customerId === id) { theirs.add(b.id); if (b.picture) seen.add(b.picture); delete b.picture; Object.assign(b, { customerId: '', name: '–', phone: '', note: '', push: [] }) } }
      for (const key of months) wipe((await store.get<Booking[]>(key))?.value ?? []) // only to learn which reviews are theirs
      await change(db => {
        check(!db.bookings.some(b => b.customerId === id && (b.status === 'booked' || b.status === 'inChair')), 409, 'hasBookings')
        const same = (x: { phone: string }) => normalizePhone(x.phone, db.settings.countryCode) === id
        wipe(db.bookings); for (const x of db.customers.find(c => c.id === id)?.cuts ?? []) seen.add(x.id)
        db.customers = db.customers.filter(c => c.id !== id); db.messages = db.messages.filter(m => m.to !== id)
        db.waitlist = db.waitlist.filter(w => !same(w)); db.weddings = db.weddings.filter(w => !same(w)); db.queue = db.queue.filter(e => !same(e))
        for (const g of db.giftCards) if (g.customerId === id) { delete g.customerId; g.name = '' }
        for (const r of db.reviews) if (theirs.has(r.bookingId)) r.name = '–'
      })
      for (const key of months) for (let saved = false; !saved;) {
        const found = await store.get<Booking[]>(key)
        if (!found?.value.some(b => b.customerId === id)) break
        wipe(found.value); saved = await store.set(key, found.value, found.etag)
      }
      for (const x of seen) await store.delete('pic/' + x)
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
        const path = url.pathname.replace(`/api${base}/`, '').replace(/\/+$/, '')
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
      let dropped: string[] = []
      await commit(origin + base, (db, say, raw) => {
        dropped = []
        const now = at(db), tomorrow = addDays(now.date, 1)
        // The evening before, only to phones that asked. What was booked this afternoon is still fresh, and one that is due its reminder gets that.
        if (now.minute >= EVENING && now.minute < EVENING + 210) for (const b of db.bookings) {
          if (b.date !== tomorrow || b.start >= 1440 || b.status !== 'booked' || b.eve || b.reminded || !b.push?.length || minutesUntil(now, b) <= db.settings.remindHours * 60) continue
          b.eve = true
          const made = shopNow(new Date(b.createdAt), db.settings.timezone)
          if ((made.date === now.date && made.minute >= EVENING - 180) || db.bookings.some(x => x !== b && !!b.group && x.group === b.group && x.date === b.date && x.eve && x.status === 'booked')) continue
          raw({ ...pushOnly(db, 'tomorrow', b, 8 * 3600), bookingId: b.id })
        }
        // A few words on Google, asked of everybody the same way: after the visit is over, by day, and not again for three months.
        if (db.settings.googleReview && now.minute >= 600 && now.minute < 1260) for (const b of db.bookings) {
          if (b.status !== 'done' || !b.push?.length || (b.date === now.date ? now.minute < b.end + 120 : b.date !== addDays(now.date, -1))) continue
          const c = db.customers.find(x => x.id === b.customerId)
          if (!c || c.blocked || (c.askedGoogle && c.askedGoogle > addDays(now.date, -90))) continue
          c.askedGoogle = now.date
          raw({ ...pushOnly(db, 'google', b, 8 * 3600), bookingId: b.id, url: '/my?code=' + b.code })
        }
        // Some weeks after a visit, once, and only to people who have nothing booked and have not been back.
        const weeks = Math.min(12, db.settings.againWeeks), more = Math.min(4, db.settings.backWeeks) * 7, visits = new Map<string, Set<string>>()
        if (weeks) for (const b of db.bookings) if (b.status === 'done' && b.customerId && !b.wedding) visits.set(b.customerId, (visits.get(b.customerId) ?? new Set()).add(b.date))
        // Someone who comes every two weeks is late after sixteen days. For everyone else the shop's number of weeks counts.
        const wait = (id: string) => {
          const days = [...visits.get(id)!].sort(), gaps = days.slice(1).map((d, k) => daysBetween(days[k], d)).sort((a, z) => a - z)
          return gaps.length < 2 ? weeks * 7 : Math.round(Math.min(73, Math.max(7, gaps[gaps.length >> 1])) * 1.15)
        }
        if (weeks && now.minute >= AGAIN && now.minute < AGAIN + 180) for (const b of db.bookings) {
          if (b.status !== 'done' || b.wedding || !b.customerId || !b.push?.length) continue
          const late = daysBetween(b.date, now.date) - wait(b.customerId), what = late >= 0 && late < 7 && !b.again ? 'again' : more && late >= more && late < more + 7 && b.again && !b.back ? 'back' : ''
          if (!what) continue
          if (db.customers.some(c => c.id === b.customerId && c.blocked) || db.bookings.some(x => x !== b && x.customerId === b.customerId && (x.date > b.date ? x.status === 'booked' || x.status === 'inChair' || x.status === 'done' : x.date === b.date && (what === 'back' ? x.back : x.again)))) continue
          b[what] = true
          raw({ ...pushOnly(db, what, b, 24 * 3600), bookingId: b.id, url: '/book?again=' + b.code })
        }
        for (const b of db.bookings) {
          const left = minutesUntil(now, b)
          if (b.status !== 'booked' || b.reminded || !b.customerId || left <= 0 || left > db.settings.remindHours * 60) continue
          b.reminded = true
          // People who come together share a phone, so one reminder is enough.
          if (b.group && db.bookings.some(x => x !== b && x.group === b.group && x.date === b.date && x.reminded && x.reminderTries && x.status === 'booked' && Math.abs(x.start - b.start) <= 240)) continue
          b.reminderTries = (b.reminderTries ?? 0) + 1; say('reminder', b)
        }
        // What was wanted has been cut by now, or never will be. The picture itself goes below.
        for (const b of db.bookings) if (b.picture && (b.status === 'cancelled' || b.date < addDays(now.date, -7))) { dropped.push(b.picture); delete b.picture }
        db.weddings = db.weddings.filter(w => w.date >= addDays(now.date, -KEEP_DAYS)); db.queue = db.queue.filter(e => e.date === now.date); db.waitlist = db.waitlist.filter(w => w.date >= now.date)
      })
      for (const id of dropped) await store.delete('pic/' + id)
      const { db } = await loadDatabase(store), edge = addDays(at(db).date, -KEEP_DAYS)
      const move = async <T extends { id: string; date: string }>(folder: string, old: T[]) => {
        for (const month of new Set(old.map(b => b.date.slice(0, 7)))) {
          const key = folder + month, moving = old.filter(b => b.date.startsWith(month))
          for (let saved = false; !saved;) {
            const found = await store.get<T[]>(key), have = found?.value ?? []
            saved = await store.set(key, [...have, ...moving.filter(b => !have.some(h => h.id === b.id))], found?.etag ?? null)
          }
        }
        return new Set(old.map(b => b.id))
      }
      const visits = await move('archive/', db.bookings.filter(b => b.date < edge).map(({ push: _p, eve: _e, again: _a, back: _b, picture: _c, sooner: _s, earlier: _l, late: _t, told: _o, ...b }) => b)), sales = await move('sales/', db.sales.filter(b => b.date < edge))
      if (visits.size || sales.size) await transact(store, d => { d.bookings = d.bookings.filter(b => !visits.has(b.id)); d.sales = d.sales.filter(b => !sales.has(b.id)); d.blocks = d.blocks.filter(b => b.date >= edge) })
      const { minute: hour } = shopNow(clock(), db.settings.timezone) // by the clock: a shop may still be open
      if (hour >= 180 && hour < 190) { // once a night
        const keys = await store.list('pic/'), { db } = await loadDatabase(store), used = new Set([...db.bookings.map(b => b.picture), ...db.customers.flatMap(c => c.cuts?.map(x => x.id) ?? [])])
        for (const key of keys.filter(k => !used.has(k.slice(4))).slice(0, 200)) await store.delete(key)
      }
      if (push && hour >= 180 && hour < 190) { // once a night
        const used = new Set([...db.bookings, ...db.queue, ...db.waitlist, ...db.weddings].flatMap(x => x.push ?? []).concat((db.staffPush ?? []).map(d => d.id)))
        for (const key of (await store.list('push/')).filter(k => !used.has(k.slice(5))).slice(0, 200)) await store.delete(key)
      }
      for (const key of (await store.list('rate/')).slice(0, 60)) {
        const found = await store.get<{ until: number }>(key)
        if (found && found.value.until < clock().getTime()) await store.delete(key)
      }
    },
  }
}
