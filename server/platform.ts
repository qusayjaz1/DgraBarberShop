import type { AdminShop, AdminState, Database, Directory, Lang, OwnerPlan, Plans, ShopCard, ShopEntry, ShopKind, ShopStatus, WeddingShop } from '../shared/types.ts'
import { onWall } from '../shared/cuts.ts'
import { langOf } from '../shared/lang.ts'
import { isPlan, paid, planFor, priceOf, roomIn, standing, suggested } from '../shared/plans.ts'
import { priceRange } from '../shared/prices.ts'
import { hoursFor, nextFree, queueSummary, workNow } from '../shared/slots.ts'
import { addDays, isDate, normalizePhone, realDay, shopNow } from '../shared/time.ts'
import { freeFor } from '../shared/weddings.ts'
import { createApi, rated, type ApiOptions } from './api.ts'
import { allowAttempt, hashPin, makeToken, openToken, pinMatches, readToken, signToken } from './auth.ts'
import { check, freshDatabase, HttpError, loadDatabase, newBarber, newId, randomCode, transact } from './db.ts'
import type { Store } from './store.ts'

/** The shop that was here before there were others. It keeps its place in the store and its short addresses. */
const FIRST = 'main'
const CARD_AGE = 60e3, TEXTS_PER_SHOP = 300
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } })
const str = (v: unknown, max: number) => typeof v === 'string' ? v.trim().slice(0, max) : ''
const plain = (v: unknown, max: number) => str(v, max + 20).replace(/[\s:/\\@]+|\.(?=\S)/g, ' ').trim().slice(0, max)
const perOf = (v: unknown) => v === 'year' ? 'year' as const : 'month' as const
const kindOf = (v: unknown): ShopKind => v === 'solo' || v === 'wedding' ? v : 'shop'

/** One shop's own corner of the store. Nothing in it can reach another shop's keys. */
export function cornerOf(store: Store, id: string): Store {
  if (id === FIRST) return store
  const at = `s/${id}/`
  return {
    known: true, // a shop is only ever made by `open`, never by looking at it
    get: async <T>(key: string) => key === 'legacy' ? null : store.get<T>(at + key),
    set: (key, value, etag) => store.set(at + key, value, etag),
    delete: key => store.delete(at + key),
    list: async prefix => (await store.list(at + prefix)).map(k => k.slice(at.length)),
  }
}

const first = (now: Date): ShopEntry => ({ id: FIRST, kind: 'shop', status: 'live', contact: { name: '', phone: '' }, createdAt: now.toISOString(), invite: '' })

export function createPlatform({ store, sms, push, now: clock = () => new Date(), setupCode, inlineImages }: Pick<ApiOptions, 'store' | 'sms' | 'push' | 'now' | 'setupCode' | 'inlineImages'>) {
  async function directory(): Promise<{ dir: Directory; etag: string }> {
    for (;;) {
      const found = await store.get<Directory>('directory')
      if (found) return { dir: found.value, etag: found.etag }
      await store.set('directory', { secret: randomCode(48), adminPinHash: '', adminPinVersion: 0, shops: [first(clock())], log: [] } satisfies Directory, null)
    }
  }
  async function change<T>(fn: (dir: Directory) => T | Promise<T>): Promise<T> {
    for (let i = 0; i < 12; i++) {
      const { dir, etag } = await directory(), result = await fn(dir)
      if (await store.set('directory', dir, etag)) return result
      await new Promise(r => setTimeout(r, Math.random() * 25 * (i + 1)))
    }
    throw new HttpError(503, 'busy')
  }
  /** The plans run on one clock, wherever a shop is. */
  const day = () => shopNow(clock(), 'Asia/Jerusalem').date
  /** Prices nobody has saved yet are a suggestion to the admin, not an offer to anyone. */
  const shown = ({ how: _, ...plans }: Plans) => plans.set ? plans : { ...plans, list: plans.list.map(p => ({ ...p, month: 0, year: 0 })) }
  const ownerPlan = ({ plan }: ShopEntry, { plans = suggested }: Directory): OwnerPlan | null => {
    if (!plan) return null
    const p = priceOf(plans, plan.id)
    return { id: plan.id, per: plan.per, until: plan.until, standing: standing(plan, day()), price: plans.set ? p[plan.per] : 0, currency: plans.currency, barbers: p.barbers, how: plans.how, plans: shown(plans).list }
  }
  /** The free days start once, on the day customers can first book. */
  const begin = (e: ShopEntry, dir: Directory) => { if (e.plan && !e.plan.until) e.plan.until = addDays(day(), (dir.plans ?? suggested).trialDays) }

  const baseOf = (id: string) => id === FIRST ? '' : '/s/' + id
  const shopApi = (e: ShopEntry, dir: Directory, base = baseOf(e.id)) => {
    const live = e.status === 'live'
    // A shop nobody has approved must not send texts someone else pays for.
    return createApi({
      store: cornerOf(store, e.id), shared: store, push, sms: live ? sms : { ...sms, on: false, send: async () => false }, now: clock, inlineImages, live, needsOwner: e.id === FIRST, base, shops: dir.shops.filter(s => s.status === 'live').length,
      setupCode: e.invite || (e.id === FIRST ? setupCode : randomCode(24)), textsPerDay: e.id === FIRST ? undefined : TEXTS_PER_SHOP, plan: ownerPlan(e, dir),
    })
  }
  const limit = async (req: Request, bucket: string, max: number, windowMs: number) => {
    const ip = req.headers.get('x-real-ip') ?? 'local'
    check((await allowAttempt(store, bucket, ip, max, windowMs, clock())).ok, 429, 'slowDown')
  }

  // --- what everyone sees --------------------------------------------------------------------------------------

  function describe(e: ShopEntry, db: Database): ShopCard {
    const s = db.settings, clockNow = shopNow(clock(), s.timezone), now = workNow(db, clockNow), real = (x: { date: string; start: number } | null) => { const at = x && realDay(x.date, x.start); return at && { date: at.date, start: at.minute } }, team = db.barbers.filter(b => b.active), services = db.services.filter(x => x.active), packages = db.packages.filter(p => p.active)
    const faces = team.map(({ id, name, nameAr, nameHe, photo, weddings }, k) => ({ id, name, nameAr, nameHe, photo, weddings, next: real(nextFree(db, team[k], now)) }))
    const next = faces.map(f => f.next).filter(x => x !== null).sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start)[0] ?? null
    const cuts = onWall(db.styles, db.services), names = (x: { name: string; nameAr: string; nameHe: string }) => [x.name, x.nameAr, x.nameHe]
    return {
      id: e.id, kind: e.kind, name: s.shopName, nameAr: s.shopNameAr, nameHe: s.shopNameHe, area: s.area, areaAr: s.areaAr, areaHe: s.areaHe, about: s.about, aboutAr: s.aboutAr, aboutHe: s.aboutHe,
      currency: s.currency, lat: s.lat, lng: s.lng, today: clockNow.date, barbers: team.length, faces: faces.slice(0, 8), from: services.length ? Math.min(...services.map(x => priceRange(x, team).price)) : 0,
      rating: rated(db.reviews.filter(r => r.status === 'shown')), next, queue: queueSummary(db, now),
      open: team.some(b => { const h = hoursFor(db, b, now.date); return h && now.minute >= h.start && now.minute < h.end }),
      weddingFrom: packages.length ? Math.min(...packages.map(p => p.price)) : 0, art: cuts.slice(0, 3).map(c => c.art),
      words: [...new Set([...services, ...cuts, ...team, ...packages].flatMap(names))].filter(Boolean).join(' ').slice(0, 1500),
    }
  }
  /** Cards are worked out at most once a minute. A shop that cannot be read is left out rather than taking the list down with it. */
  async function card(e: ShopEntry): Promise<ShopCard | null> {
    try {
      const own = cornerOf(store, e.id), kept = await own.get<{ at: number; card: ShopCard }>('card')
      if (kept && clock().getTime() - kept.value.at < CARD_AGE && kept.value.at <= clock().getTime()) return kept.value.card
      const fresh = describe(e, (await loadDatabase(own)).db)
      await own.set('card', { at: clock().getTime(), card: fresh }, kept?.etag ?? null)
      return fresh
    } catch (error) { console.error('Shop not listed', e.id, error); return null }
  }

  function addressFor(dir: Directory, name: string, taken: string[]) {
    const word = name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24).replace(/-+$/, ''), stem = word.length > 2 ? word : 'shop-' + randomCode(5).toLowerCase()
    let id = stem
    for (let n = 2; id === FIRST || dir.shops.some(s => s.id === id) || taken.includes(id); n++) id = `${stem}-${n}`
    return id
  }
  /** Writes a new shop's data first, then its line in the directory, so a listed shop always opens. */
  async function open(v: any, status: ShopStatus, pinHash: string) {
    const name = plain(v.name, 40), barber = plain(v.barber, 40), kind = kindOf(v.kind), lang: Lang = langOf(v.lang), phone = str(v.phone, 24).replace(/[^\d+ ()-]/g, '')
    check(name, 400, 'name'); check(barber, 400, 'barberName')
    const db = freshDatabase(randomCode(48)), s = db.settings
    check(normalizePhone(phone, s.countryCode), 400, 'phone')
    Object.assign(s, { shopName: name, shopNameAr: '', shopNameHe: '', area: plain(v.area, 40), phone, whatsapp: phone })
    db.barbers = [{ ...newBarber(), name: barber, weddings: kind === 'wedding', anyHours: kind !== 'shop' }]
    if (kind === 'wedding') db.packages = [{ id: newId(), name: 'Groom', nameAr: 'العريس', nameHe: 'חתן', text: 'Cut, beard and hot towel', textAr: 'قص شعر ولحية ومنشفة ساخنة', textHe: 'תספורת, זקן ומגבת חמה', price: 300, people: 1, extra: 60, minutes: 60, extraMinutes: 30, travel: 0, deposit: 0, place: 'both', active: true }]
    db.ownerPinHash = pinHash; db.ownerPinVersion = pinHash ? 1 : 0
    const invite = randomCode(10)
    const room = (dir: Directory) => check(dir.shops.length < 500 && (status !== 'waiting' || dir.shops.filter(x => x.status === 'waiting').length < 60), 409, 'fullUp')
    // Whoever writes the data first has the address, so two shops of one name can never share it.
    const taken: string[] = []
    let id = ''
    for (;;) { const { dir } = await directory(); room(dir); id = addressFor(dir, name, taken); if (await cornerOf(store, id).set('db', db, null)) break; taken.push(id); check(taken.length < 20, 503, 'busy') }
    try { await change(dir => {
      room(dir)
      dir.shops.push({ id, kind, status: 'waiting', contact: { name: plain(v.owner, 40) || barber, phone }, createdAt: clock().toISOString(), invite, plan: { id: isPlan(v.plan) ? v.plan : planFor(kind), per: perOf(v.per), until: '', payments: [] } })
    }) } catch (e) { await cornerOf(store, id).delete('db'); throw e }
    if (status !== 'waiting') await change(dir => { const e = dir.shops.find(x => x.id === id); if (e) { e.status = status; begin(e, dir) } note(dir, 'added', id) })
    return { shop: id, invite, db, lang }
  }
  const note = (dir: Directory, what: Directory['log'][number]['what'], shop: string) => { dir.log = [{ at: clock().toISOString(), what, shop }, ...dir.log].slice(0, 100) }

  /** An owner moving to another plan. It counts from the next payment, and the barbers they have must fit. */
  async function changePlan(req: Request, e: ShopEntry, body: any) {
    const { db } = await loadDatabase(cornerOf(store, e.id)), token = (req.headers.get('authorization') ?? '').replace(/^Bearer /, '')
    check((await readToken(db, token, clock()))?.role === 'owner', 401, 'signIn'); check(e.plan, 404, 'notFound'); check(isPlan(body?.plan), 400, 'action')
    return json(await change(dir => {
      const own = dir.shops.find(s => s.id === e.id)
      check(own?.plan, 404, 'notFound'); check(db.barbers.filter(b => b.active).length <= roomIn(dir.plans ?? suggested, body.plan), 409, 'planSmall')
      Object.assign(own.plan, { id: body.plan, per: perOf(body.per) })
      return ownerPlan(own, dir)
    }))
  }

  async function publicRoute(req: Request, route: string, url: URL, body: any): Promise<Response | null> {
    if (route === 'GET plans') return json(shown((await directory()).dir.plans ?? suggested))
    if (route === 'GET shops') {
      const { dir } = await directory(), cards = await Promise.all(dir.shops.filter(s => s.status === 'live').map(card))
      return json({ shops: cards.filter(c => c !== null), needsAdmin: !dir.adminPinHash })
    }
    if (route === 'GET weddings') {
      const { dir } = await directory(), date = url.searchParams.get('date'), day = isDate(date) ? date : null
      const list = await Promise.all(dir.shops.filter(s => s.status === 'live').map(async (e): Promise<WeddingShop | null> => {
        try {
          const about = await card(e)
          if (!about?.weddingFrom) return null
          const { db } = await loadDatabase(cornerOf(store, e.id)), packages = db.packages.filter(p => p.active), shortest = Math.min(...packages.map(p => p.minutes))
          return { shop: about, packages, barbers: db.barbers.filter(b => b.active && b.weddings).map(b => ({ id: b.id, name: b.name, nameAr: b.nameAr, nameHe: b.nameHe, photo: b.photo, specialty: b.specialty, specialtyAr: b.specialtyAr, specialtyHe: b.specialtyHe, free: day ? freeFor(db, b, day, shortest) : null })) }
        } catch (error) { console.error('Wedding shop not listed', e.id, error); return null }
      }))
      return json(list.filter(x => x !== null))
    }
    if (route === 'POST join') {
      check(/^\d{6,12}$/.test(str(body.pin, 20)), 400, 'pinShort')
      check(plain(body.name, 40), 400, 'name'); check(plain(body.barber, 40), 400, 'barberName'); check(normalizePhone(body.phone, '972'), 400, 'phone')
      await limit(req, 'join', 4, 864e5)
      const { shop, db } = await open(body, 'waiting', await hashPin(str(body.pin, 20)))
      return json({ shop, token: await signToken(db, 'owner', clock()) }, 201)
    }
    return null
  }

  // --- the admin -----------------------------------------------------------------------------------------------

  const adminToken = (dir: Directory) => makeToken(dir.secret, 'admin', dir.adminPinVersion, clock())
  const isAdmin = async (dir: Directory, token: string) => { const c = await openToken(dir.secret, token, clock()); return c?.who === 'admin' && c.v === dir.adminPinVersion && !!dir.adminPinHash }

  async function adminRoute(req: Request, route: string, path: string, body: any): Promise<Response> {
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer /, ''), pin = str(body.pin, 20)
    if (route === 'POST admin/setup') {
      await limit(req, 'admin-setup', 10, 900e3)
      check(/^\d{6,12}$/.test(pin), 400, 'pinShort')
      if (setupCode) check(body.setupCode === setupCode, 403, 'setupCode')
      else { // no code was set up, so it takes the owner of the first shop
        const { db } = await loadDatabase(store)
        check(!db.ownerPinHash || (await readToken(db, token, clock()))?.role === 'owner', 403, 'firstOwner')
      }
      const hash = await hashPin(pin)
      return json({ token: await change(dir => { check(!dir.adminPinHash, 403, 'alreadySetUp'); dir.adminPinHash = hash; dir.adminPinVersion++; return adminToken(dir) }) })
    }
    if (route === 'POST admin/login') {
      const ip = req.headers.get('x-real-ip') ?? 'local', mine = await allowAttempt(store, 'admin', ip, 5, 900e3, clock())
      check(mine.ok, 429, 'locked'); check((await allowAttempt(store, 'admin-all', 'admin', 30, 900e3, clock())).ok, 429, 'locked')
      const { dir } = await directory()
      check(await pinMatches(pin, dir.adminPinHash), 401, 'wrongPin')
      await store.delete(mine.key)
      return json({ token: await adminToken(dir) })
    }
    const { dir } = await directory()
    check(await isAdmin(dir, token), 401, 'signIn')
    const asAdmin = <T>(fn: (dir: Directory) => T | Promise<T>) => change(async d => { check(await isAdmin(d, token), 401, 'signIn'); return fn(d) })

    if (route === 'GET admin/state') {
      const shops = await Promise.all(dir.shops.map(async (e): Promise<AdminShop> => {
        try {
          const { db } = await loadDatabase(cornerOf(store, e.id)), since = addDays(shopNow(clock(), db.settings.timezone).date, -30)
          return { ...e, name: db.settings.shopName, nameAr: db.settings.shopNameAr, nameHe: db.settings.shopNameHe, contact: { ...e.contact, phone: e.contact.phone || db.settings.phone }, barbers: db.barbers.filter(b => b.active).length, bookings: db.bookings.filter(b => b.date >= since && b.status !== 'cancelled').length, hasOwner: !!db.ownerPinHash, broken: false }
        } catch (error) { console.error('Shop not readable', e.id, error); return { ...e, name: e.id, nameAr: '', nameHe: '', barbers: 0, bookings: 0, hasOwner: false, broken: true } }
      }))
      return json({ shops, log: dir.log, plans: dir.plans ?? suggested, today: day() } satisfies AdminState)
    }
    if (route === 'PUT admin/plans') {
      const whole = (v: unknown, max: number) => { check(Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max, 400, 'amount'); return v as number }
      const list = suggested.list.map(p => { const v = Array.isArray(body.list) ? body.list.find((x: any) => x?.id === p.id) : null, month = whole(v?.month, 100_000), year = whole(v?.year, 1_000_000); check(month && year, 400, 'amount'); return { id: p.id, barbers: p.barbers, month, year } })
      const plans: Plans = { set: true, currency: str(body.currency, 4) || '₪', trialDays: whole(body.trialDays, 365), how: str(body.how, 300), list }
      return json(await asAdmin(d => d.plans = plans))
    }
    if (route === 'PUT admin/pin') {
      check(/^\d{6,12}$/.test(pin), 400, 'pinShort'); check((await allowAttempt(store, 'admin', 'change-pin', 5, 900e3, clock())).ok, 429, 'locked'); check(await pinMatches(str(body.current, 20), dir.adminPinHash), 403, 'wrongPin')
      const hash = await hashPin(pin)
      return json({ token: await asAdmin(d => { d.adminPinHash = hash; d.adminPinVersion++; return adminToken(d) }) })
    }
    if (route === 'POST admin/shops') { const { shop, invite } = await open(body, 'live', ''); return json({ shop, invite }, 201) }
    const one = path.match(/^admin\/shops\/([a-z0-9-]+)(\/invite|\/paid)?$/), known = one && dir.shops.find(s => s.id === one[1])
    check(known, 404, 'notFound')
    if (one[2] === '/paid' && (req.method === 'POST' || req.method === 'DELETE')) {
      return json(await asAdmin(d => {
        const e = d.shops.find(s => s.id === known.id)
        check(e?.plan?.until, 409, 'notActive')
        if (req.method === 'DELETE') { const [last, ...rest] = e.plan.payments; check(last, 409, 'notActive'); e.plan.until = last.from; e.plan.payments = rest; note(d, 'unpaid', e.id) }
        else { check(d.plans?.set, 409, 'noPrices'); e.plan = paid(e.plan, priceOf(d.plans, e.plan.id)[e.plan.per], day(), clock().toISOString()); note(d, 'paid', e.id) }
        return e.plan
      }))
    }
    if (one[2] === '/invite' && req.method === 'POST') {
      const invite = randomCode(10)
      await asAdmin(d => { d.shops.find(s => s.id === known.id)!.invite = invite; note(d, 'invite', known.id) })
      await transact(cornerOf(store, known.id), db => { db.ownerPinHash = ''; db.ownerPinVersion++ })
      return json({ invite })
    }
    if (!one[2] && req.method === 'PUT') {
      check(['live', 'paused'].includes(body.status), 400, 'action')
      return json(await asAdmin(d => { const e = d.shops.find(s => s.id === known.id)!; e.status = body.status; if (e.status === 'live') begin(e, d); if (body.kind) e.kind = kindOf(body.kind); note(d, body.status, e.id); return e }))
    }
    if (!one[2] && req.method === 'DELETE') {
      await asAdmin(d => { const e = d.shops.find(s => s.id === known.id); check(e?.status === 'waiting', 409, 'stillOpen'); d.shops = d.shops.filter(s => s !== e); note(d, 'removed', known.id) })
      const own = cornerOf(store, known.id)
      for (const key of await own.list('')) await own.delete(key)
      return json({ ok: true })
    }
    throw new HttpError(404, 'notFound')
  }

  return {
    async fetch(req: Request): Promise<Response> {
      const url = new URL(req.url)
      try {
        const shop = url.pathname.match(/^\/api\/s\/([^/]+)\//)
        if (!url.pathname.startsWith('/api/platform/')) {
          const { dir } = await directory(), e = dir.shops.find(s => s.id === (shop ? shop[1] : FIRST))
          check(e, 404, 'noShop')
          if (req.method === 'PUT' && url.pathname.endsWith('/owner/plan')) return await changePlan(req, e, await req.json().catch(() => null))
          return await shopApi(e, dir, shop ? '/s/' + e.id : '').fetch(req)
        }
        const path = url.pathname.replace('/api/platform/', '').replace(/\/+$/, ''), route = `${req.method} ${path}`
        let body: any = {}
        if (req.method !== 'GET' && req.method !== 'DELETE') { const text = await req.text(); check(text.length < 20_000, 413, 'tooBig'); try { body = text ? JSON.parse(text) : {} } catch { check(false, 400, 'json') } check(body && typeof body === 'object', 400, 'json') }
        return (path.startsWith('admin/') ? await adminRoute(req, route, path, body) : await publicRoute(req, route, url, body)) ?? json({ error: 'notFound' }, 404)
      } catch (e) {
        if (e instanceof HttpError) return json({ error: e.message }, e.status)
        console.error(e)
        return json({ error: 'server' }, 500)
      }
    },
    /** Runs every few minutes. Trouble in one shop stays in that shop. */
    async tick(origin = '') {
      const { dir } = await directory()
      // A few at a time: one after another, the last shops of a long list would run out of time.
      for (let i = 0; i < dir.shops.length; i += 8) await Promise.all(dir.shops.slice(i, i + 8).map(e => shopApi(e, dir).tick(origin).catch(error => console.error('Shop skipped', e.id, error))))
    },
  }
}
