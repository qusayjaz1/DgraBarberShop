import type { Booking, Customer, Cut, Database, Product, Service, Style } from '../../shared/types.ts'
import { addDays, shopNow, weekday } from '../../shared/time.ts'
import { asImage, drawHead, drawProduct } from '../heads.ts'
import { hashPin } from '../../server/auth.ts'
import { freshDatabase, newId, randomCode } from '../../server/db.ts'
import { fromTemplate } from '../../server/notify.ts'
import { DEMO_PIN } from './pin.ts'

export { DEMO_PIN }
const first = [['Sami', 'سامي'], ['Yazan', 'يزن'], ['Karim', 'كريم'], ['Laith', 'ليث'], ['Tareq', 'طارق'], ['Fadi', 'فادي'], ['Adam', 'آدم'], ['Bilal', 'بلال'], ['Hadi', 'هادي'], ['Rami', 'رامي'], ['Nabil', 'نبيل'], ['Jad', 'جاد'], ['Majd', 'مجد'], ['Anas', 'أنس'], ['Khaled', 'خالد'], ['Mahdi', 'مهدي'], ['Wael', 'وائل'], ['Ziad', 'زياد'], ['Amir', 'أمير'], ['Osama', 'أسامة'], ['Basel', 'باسل'], ['Eyad', 'إياد'], ['Hamza', 'حمزة']]
const last = [['Khoury', 'خوري'], ['Nasser', 'ناصر'], ['Awad', 'عوض'], ['Hamdan', 'حمدان'], ['Saleh', 'صالح'], ['Mansour', 'منصور'], ['Zidan', 'زيدان'], ['Qasem', 'قاسم'], ['Salman', 'سلمان'], ['Issa', 'عيسى'], ['Haddad', 'حداد'], ['Barakat', 'بركات'], ['Taha', 'طه'], ['Darwish', 'درويش'], ['Younis', 'يونس'], ['Jaber', 'جابر'], ['Sabbagh', 'صباغ'], ['Odeh', 'عودة'], ['Shaheen', 'شاهين'], ['Farah', 'فرح'], ['Najjar', 'نجار'], ['Rizq', 'رزق']]
const people = Array.from({ length: 340 }, (_, i): [string, string] => { const a = first[i % first.length], b = last[(i + Math.floor(i / 22)) % last.length]; return [`${a[0]} ${b[0]}`, `${a[1]} ${b[1]}`] })
const hebrew: [string, string][] = [['Noam', 'נועם'], ['Itai', 'איתי'], ['Yonatan', 'יונתן'], ['Omer', 'עומר']]
const notes = ['Mid fade, 1.5 on the sides. Leave the top long.', 'Skin fade from zero. Sharp line at the front.', 'Sensitive skin, no alcohol after the beard.', 'Scissors only on top.', '2 on the sides, square at the neck.']

/** A believable shop with two months behind it. Made-up people, used by `npm run dev` and the demo only. */
export async function sampleDatabase(now: Date, midday = false): Promise<Database> {
  const db = freshDatabase(randomCode(48)), s = db.settings
  let n = 41
  const rnd = () => (n = (n * 48271) % 2147483647) / 2147483647, pickOne = <T,>(l: readonly T[]) => l[Math.floor(rnd() * l.length)]
  if (midday) { // the demo shop is always open, wherever the viewer is
    const shift = ((14 - now.getUTCHours() + 36) % 24) - 12
    s.timezone = shift === 0 ? 'Etc/GMT' : `Etc/GMT${shift > 0 ? '-' : '+'}${Math.abs(shift)}`
  }
  Object.assign(s, { phone: '059 000 0100', whatsapp: '059 000 0100', address: 'Main Street, next to the bakery', addressAr: 'الشارع الرئيسي، بجانب المخبز', addressHe: 'הרחוב הראשי, ליד המאפייה', about: 'Three chairs, no rush, coffee on us.', aboutAr: 'ثلاثة كراسٍ، بلا استعجال، والقهوة علينا.', aboutHe: 'שלושה כיסאות, בלי לחץ, והקפה עלינו.', mapsUrl: 'https://maps.google.com/?q=barber+shop', instagram: 'fadeline.sample' })
  db.barbers.push({ ...db.barbers[0], id: 'b3', name: 'Yousef', nameAr: 'يوسف', nameHe: 'יוסף', specialty: 'Beards and hot towel', specialtyAr: 'لحى ومنشفة ساخنة', specialtyHe: 'זקן ומגבת חמה', commission: 45 })
  for (const [n, art, back] of [[0, 'full', '#f4a7b0'], [1, 'slick', '#ffc531'], [2, 'beard', '#7fc8a9']] as const) db.barbers[n].photo = asImage(drawHead(art, 'x', '', '#1a1c2e'), back)
  const product = (id: string, n: number, back: string, name: string, nameAr: string, nameHe: string, price: number, cost: number, stock: number): Product => ({ id, name, nameAr, nameHe, price, cost, stock, lowAt: 3, photo: asImage(drawProduct(n), back), active: true })
  db.products = [
    product('p1', 0, '#ffc531', 'Matte clay', 'كلاي مطفي', 'חימר מט', 45, 20, 14), product('p2', 1, '#f4a7b0', 'Daily shampoo', 'شامبو يومي', 'שמפו יומי', 38, 16, 9),
    product('p3', 2, '#7fc8a9', 'Beard oil', 'زيت لحية', 'שמן לזקן', 55, 24, 2), product('p4', 3, '#a9d3f5', 'Pocket comb', 'مشط جيب', 'מסרק כיס', 15, 4, 31),
  ]
  db.ownerPinHash = await hashPin(DEMO_PIN); db.ownerPinVersion = 1
  for (const b of db.barbers) { b.pinHash = await hashPin(DEMO_PIN); b.pinVersion = 1 }
  const { date: today, minute } = shopNow(now, s.timezone), day = weekday(today)
  s.hours = s.hours.map((h, i) => ({ ...h, closed: i === (day + 5) % 7, close: i === (day + 6) % 7 ? 1140 : h.close }))

  db.customers = people.map(([en, ar], i): Customer => { const [he] = i % 23 === 5 ? [hebrew[(i / 23 | 0) % 4][1]] : ['']; return ({ id: `97259000${1000 + i * 23}`, name: he || (i % 3 ? en : ar), phone: `059 000 ${1000 + i * 23}`, note: i % 3 === 1 ? notes[Math.floor(i / 3) % notes.length] : '', visits: 0, noShows: 0, spent: 0, stamps: 0, firstAt: '', lastAt: '', blocked: false }) })
  const cutFor = (x?: Style): Cut | null => x ? { id: x.id, name: x.name, nameAr: x.nameAr, nameHe: x.nameHe, art: x.art, photo: '', fade: rnd() > .5 ? pickOne(['low', 'mid', 'high'] as const) : '' } : null
  const make = (date: string, start: number, barberId: string, c: Customer, items: Service[], over: Partial<Booking> = {}): Booking => {
    const i = db.customers.indexOf(c)
    return {
      id: newId(), code: randomCode(), customerId: c.id, name: c.name, phone: c.phone, lang: /[\u0590-\u05ff]/.test(c.name) ? 'he' : i % 3 ? 'en' : 'ar', items: items.map(({ id, name, nameAr, nameHe, price, duration }) => ({ id, name, nameAr, nameHe, price, duration })),
      barberId, date, start, end: start + items.reduce((t, x) => t + x.duration, 0), price: items.reduce((t, x) => t + x.price, 0), status: 'booked', source: rnd() > .3 ? 'online' : 'staff', note: '',
      createdAt: new Date(now.getTime() - 864e5).toISOString(), reminded: true, reviewed: false, cancelledBy: '', payment: null, cut: rnd() > .3 ? cutFor(pickOne(db.styles.filter(x => x.serviceId === items[0].id))) : null, ...over,
    }
  }
  const settle = (b: Booking) => {
    const c = db.customers.find(x => x.id === b.customerId)!, roll = rnd()
    if (roll < .05) { b.status = 'noshow'; c.noShows++; return }
    if (roll < .1) { b.status = 'cancelled'; b.cancelledBy = 'customer'; return }
    b.status = 'done'; b.payment = { amount: b.price, tip: rnd() > .55 ? pickOne([5, 10, 10, 15, 20]) : 0, method: rnd() > .35 ? 'cash' : 'card', free: false }
    if (rnd() > .82) { const p = pickOne(db.products); db.sales.push({ id: newId(), date: b.date, createdAt: b.date + 'T12:00:00Z', items: [{ id: p.id, name: p.name, nameAr: p.nameAr, nameHe: p.nameHe, price: p.price, cost: p.cost, qty: 1 }], amount: p.price, method: b.payment.method, barberId: b.barberId, bookingId: b.id }) }
    c.visits++; c.spent += b.price; c.stamps = (c.stamps + 1) % (s.loyaltyEvery + 1); c.lastAt = b.date; c.firstAt ||= b.date
  }
  for (let back = 64; back >= -9; back--) {
    const date = addDays(today, -back), hours = s.hours[weekday(date)]
    if (hours.closed) continue
    const free = [...db.customers]
    const rush = weekday(date) === (day + 4) % 7 ? 1.5 : 1
    for (const barber of db.barbers) {
      for (let start = hours.open + pickOne([0, 15, 30, 45]); start < hours.close - 60;) {
        const items = [pickOne([db.services[0], db.services[1], db.services[1], db.services[2], db.services[3]])], length = items[0].duration, hour = start / 60
        const demand = (hour > 16 ? .82 : hour > 12 ? .55 : .42) * rush * (back < 0 ? Math.max(.12, .75 + back * .09) : 1) * (1 - back * .003)
        if (rnd() < demand) {
          const busyNow = back === 0 && start <= minute && start + length > minute
          if (!(back === 0 && start <= minute && start + length > minute && barber.id === 'b3')) {
            const b = make(date, start, barber.id, free.splice(Math.floor(rnd() ** 1.5 * free.length), 1)[0], items)
            if (back > 0 || (back === 0 && start + length <= minute)) settle(b); else if (busyNow) b.status = 'inChair'
            db.bookings.push(b)
          }
        }
        start += length + pickOne([0, 0, 15])
      }
    }
  }
  // Ahmad always has someone in the chair right now, and a next client soon.
  if (!db.bookings.some(b => b.date === today && b.barberId === 'b1' && b.status === 'inChair')) {
    const start = Math.floor(minute / 15) * 15 - 15
    db.bookings = db.bookings.filter(b => !(b.date === today && b.barberId === 'b1' && b.start < start + 45 && b.end > start))
    db.bookings.push(make(today, start, 'b1', db.customers[0], [db.services[1]], { status: 'inChair', note: 'Mid fade' }))
  }
  // A father and two sons tomorrow, one after another, and a client with the same time every week.
  const clear = (date: string, barberId: string, start: number, end: number) => { db.bookings = db.bookings.filter(b => !(b.date === date && b.barberId === barberId && b.start < end && b.end > start)) }
  const family = addDays(today, s.hours[weekday(addDays(today, 1))].closed ? 2 : 1), group = newId(), series = newId()
  clear(family, 'b3', 1020, 1110)
  for (const [i, name] of [[0, 'Majd Haddad'], [1, 'Adam'], [2, 'Laith']] as const) db.bookings.push(make(family, 1020 + i * 30, 'b3', db.customers[3], [db.services[0]], { name, group, source: 'online', cut: cutFor(db.styles[[3, 8, 2][i]]), ...(i ? { code: randomCode() } : {}) }))
  for (let week = 0; week < 4; week++) {
    const date = addDays(today, 2 + week * 7)
    if (s.hours[weekday(date)].closed) continue
    clear(date, 'b1', 600, 645); db.bookings.push(make(date, 600, 'b1', db.customers[9], [db.services[1]], { series, source: 'staff', cut: cutFor(db.styles[0]) }))
  }
  for (let back = 60; back >= 0; back -= 4) db.expenses.push({ id: newId(), date: addDays(today, -back), amount: [180, 95, 240, 60][back / 4 % 4], label: ['Blades and foils', 'Towels', 'Clipper service', 'Coffee'][back / 4 % 4] })
  db.expenses.push({ id: newId(), date: addDays(today, -21), amount: 3200, label: 'Rent' })
  for (const [n, name, amount, left] of [[12, 'Rami', 150, 70], [5, 'Noam', 100, 100], [1, 'Hadi', 200, 200]] as const) db.giftCards.push({ id: newId(), code: randomCode(8), amount, balance: left, name, method: 'cash', date: addDays(today, -n), createdAt: addDays(today, -n) + 'T12:00:00Z' })
  const later = addDays(today, 1), lunch = { start: 780, end: 825 }
  db.bookings = db.bookings.filter(b => !(b.date === later && b.barberId === 'b2' && b.start < lunch.end && b.end > lunch.start))
  db.blocks.push({ id: newId(), barberId: 'b2', date: later, ...lunch, reason: 'Lunch' })
  const waiting = (i: number, mins: number, service: string) => db.queue.push({ id: newId(), code: randomCode(), name: people[i][i % 2], phone: db.customers[i].phone, lang: i % 2 ? 'ar' : 'en', serviceIds: [service], barberId: 'any', date: today, joinedAt: new Date(now.getTime() - mins * 60e3).toISOString(), status: 'waiting' })
  waiting(7, 14, 'svc1'); waiting(12, 6, 'svc3')
  const said: [number, string][] = [[5, 'Best blend I have had. In and out in forty minutes.'], [5, 'Booked from the car, chair was ready.'], [4, 'Great with the beard line. A bit busy on the weekend.'], [5, 'قصة نظيفة ودقيقة، وبدون انتظار.'], [5, 'הצבעתי על תספורת 7 וזה בדיוק מה שיצא.']]
  db.bookings.filter(b => b.status === 'done').slice(-16).filter((_, i) => i % 3 === 0).slice(0, 5).forEach((b, i) => { b.reviewed = true; db.reviews.push({ id: newId(), bookingId: b.id, name: b.name.split(' ')[0], barberId: b.barberId, rating: said[i][0], text: said[i][1], createdAt: b.date + 'T15:00:00Z', status: 'shown' }) })
  const fresh = db.bookings.filter(b => b.status === 'done').at(-1)!
  db.reviews.push({ id: newId(), bookingId: fresh.id, name: fresh.name.split(' ')[0], barberId: fresh.barberId, rating: 5, text: 'Asked for a low fade and got exactly that.', createdAt: now.toISOString(), status: 'pending' })
  db.messages = db.bookings.filter(b => b.status === 'booked').slice(0, 5).map((b, i) => ({ ...fromTemplate(db, i % 2 ? 'reminder' : 'confirm', b, 'https://your-shop.example/my'), id: newId(), to: b.customerId, createdAt: new Date(now.getTime() - i * 47 * 60e3).toISOString(), status: 'notSent' as const })).map(({ customerId: _, ...m }) => m)
  return db
}
