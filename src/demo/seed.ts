import { expectedIn, moneyOf } from '../../shared/till.ts'
import type { Barber, Booking, Customer, Cut, Database, Directory, Named, Package, Product, Service, ShopEntry, ShopKind, ShopPlan, Style, Wedding } from '../../shared/types.ts'
import { suggested } from '../../shared/plans.ts'
import { addDays, shopNow, weekday } from '../../shared/time.ts'
import { hashPin } from '../../server/auth.ts'
import { freshDatabase, newBarber, newId, randomCode } from '../../server/db.ts'
import { fromTemplate } from '../../server/notify.ts'
import { DEMO_PIN } from './pin.ts'

export { DEMO_PIN }
const first = [['Sami', 'سامي'], ['Yazan', 'يزن'], ['Karim', 'كريم'], ['Laith', 'ليث'], ['Tareq', 'طارق'], ['Fadi', 'فادي'], ['Adam', 'آدم'], ['Bilal', 'بلال'], ['Hadi', 'هادي'], ['Rami', 'رامي'], ['Nabil', 'نبيل'], ['Jad', 'جاد'], ['Majd', 'مجد'], ['Anas', 'أنس'], ['Khaled', 'خالد'], ['Mahdi', 'مهدي'], ['Wael', 'وائل'], ['Ziad', 'زياد'], ['Amir', 'أمير'], ['Osama', 'أسامة'], ['Basel', 'باسل'], ['Eyad', 'إياد'], ['Hamza', 'حمزة']]
const last = [['Khoury', 'خوري'], ['Nasser', 'ناصر'], ['Awad', 'عوض'], ['Hamdan', 'حمدان'], ['Saleh', 'صالح'], ['Mansour', 'منصور'], ['Zidan', 'زيدان'], ['Qasem', 'قاسم'], ['Salman', 'سلمان'], ['Issa', 'عيسى'], ['Haddad', 'حداد'], ['Barakat', 'بركات'], ['Taha', 'طه'], ['Darwish', 'درويش'], ['Younis', 'يونس'], ['Jaber', 'جابر'], ['Sabbagh', 'صباغ'], ['Odeh', 'عودة'], ['Shaheen', 'شاهين'], ['Farah', 'فرح'], ['Najjar', 'نجار'], ['Rizq', 'رزق']]
const people = Array.from({ length: 340 }, (_, i): [string, string] => { const a = first[i % first.length], b = last[(i + Math.floor(i / 22)) % last.length]; return [`${a[0]} ${b[0]}`, `${a[1]} ${b[1]}`] })
const hebrew: [string, string][] = [['Noam', 'נועם'], ['Itai', 'איתי'], ['Yonatan', 'יונתן'], ['Omer', 'עומר']]
const notes = ['Mid fade, 1.5 on the sides. Leave the top long.', 'Skin fade from zero. Sharp line at the front.', 'Sensitive skin, no alcohol after the beard.', 'Scissors only on top.', '2 on the sides, square at the neck.']

type Names = Pick<Named, 'name' | 'nameAr' | 'nameHe'>
interface Person extends Names { known: [string, string, string]; bio?: [string, string, string]; weddings?: boolean }
/** What makes one sample shop different from the next. */
interface Profile { id: string; kind: ShopKind; seed: number; names: [string, string, string]; area: [string, string, string]; about: [string, string, string]; lat: number; lng: number; price: number; team: Person[]; packages: number; /** Days of history; more for the shop the demo signs in to. */ days: number; closed?: boolean; queue: boolean; busy: number; stars: number }
const who = (name: string, nameAr: string, nameHe: string, known: Person['known'], more: Partial<Person> = {}): Person => ({ name, nameAr, nameHe, known, ...more })
/** The made-up barbers, drawn like the haircuts. */
const portraits = import.meta.glob<string>('./team/*.webp', { eager: true, query: '?inline', import: 'default' }), portrait = (name: string) => portraits[`./team/${name.toLowerCase()}.webp`]
const main: Profile = { id: 'main', kind: 'shop', seed: 41, names: ['Corner Chair', 'كرسي الزاوية', 'הכיסא בפינה'], area: ['Old Town', 'البلدة القديمة', 'העיר העתיקה'], about: ['Three chairs, no rush, coffee on us.', 'ثلاثة كراسٍ، بلا استعجال، والقهوة علينا.', 'שלושה כיסאות, בלי לחץ, והקפה עלינו.'], lat: 31.9012, lng: 35.2041, price: 1, team: [], packages: 2, days: 64, queue: true, busy: 1, stars: 5 }
const street: Profile[] = [
  { id: 'cedar-comb', kind: 'shop', seed: 977, names: ['Cedar & Comb', 'أرز ومشط', 'ארז ומסרק'], area: ['Harbour', 'الميناء', 'הנמל'], about: ['Four chairs facing the water.', 'أربعة كراسٍ مقابل البحر.', 'ארבעה כיסאות מול המים.'], lat: 31.9121, lng: 35.1893, price: 1.3, packages: 0, days: 21, queue: false, busy: .7, stars: 9, team: [who('Salim', 'سليم', 'סלים', ['Scissor cuts', 'القص بالمقص', 'תספורת מספריים']), who('Nir', 'نير', 'ניר', ['Curly hair', 'الشعر المجعد', 'שיער מתולתל']), who('Haitham', 'هيثم', 'היית׳ם', ['Short crops', 'القصات القصيرة', 'תספורות קצרות']), who('Murad', 'مراد', 'מוראד', ['Clean shaves', 'الحلاقة بالموس', 'גילוח חלק'])] },
  { id: 'noor-grooms', kind: 'wedding', seed: 5231, names: ['Noor Grooms', 'نور العرسان', 'נור לחתנים'], area: ['Upper Market', 'السوق العلوي', 'השוק העליון'], about: ['Grooms only on wedding days. We come to you.', 'العرسان فقط في أيام الأعراس. نأتي إليك.', 'בימי חתונה רק חתנים. מגיעים אליך.'], lat: 31.8954, lng: 35.2177, price: 1.4, packages: 3, days: 21, queue: false, busy: .5, stars: 8, team: [who('Noor', 'نور', 'נור', ['Grooms and their fathers', 'العرسان وآباؤهم', 'חתנים ואבות'], { weddings: true }), who('Ihab', 'إيهاب', 'איהאב', ['Beard shaping', 'رسم اللحية', 'עיצוב זקן'], { weddings: true })] },
  { id: 'itai-cuts', kind: 'solo', seed: 7717, names: ['Itai Cuts', 'إيتاي للحلاقة', 'איתי תספורות'], area: ['Station Road', 'شارع المحطة', 'דרך התחנה'], about: ['One chair. One person at a time.', 'كرسي واحد. شخص واحد في كل مرة.', 'כיסא אחד. אדם אחד בכל פעם.'], lat: 31.9079, lng: 35.2236, price: 1.1, packages: 0, days: 21, queue: false, busy: 1.15, stars: 6, team: [who('Itai', 'إيتاي', 'איתי', ['Long hair', 'الشعر الطويل', 'שיער ארוך'])] },
  { id: 'north-gate', kind: 'shop', seed: 3301, names: ['North Gate Barbers', 'حلاقو البوابة الشمالية', 'ספרי השער הצפוני'], area: ['North Gate', 'البوابة الشمالية', 'השער הצפוני'], about: ['Walk in, sit down, look sharp.', 'ادخل واجلس واخرج أنيقاً.', 'נכנסים, יושבים, יוצאים חדים.'], lat: 31.9246, lng: 35.2008, price: .8, packages: 1, days: 21, queue: true, busy: .95, stars: 7, team: [who('Jamal', 'جمال', 'ג׳מאל', ['Fast fades', 'فيد سريع', 'פייד מהיר'], { weddings: true }), who('Dror', 'درور', 'דרור', ['Beards', 'اللحى', 'זקנים']), who('Anwar', 'أنور', 'אנואר', ['Kids', 'الأطفال', 'ילדים'])] },
  { id: 'late-chair', kind: 'solo', seed: 6113, names: ['The Late Chair', 'الكرسي الليلي', 'הכיסא המאוחר'], area: ['Harbour', 'الميناء', 'הנמל'], about: ['Evenings only.', 'في المساء فقط.', 'רק בערבים.'], lat: 31.9148, lng: 35.1851, price: 1, packages: 0, days: 21, queue: false, busy: .6, stars: 4, closed: true, team: [who('Ramzi', 'رمزي', 'רמזי', ['Slick backs', 'تسريح للخلف', 'סירוק לאחור'])] },
]

const said: [number, string][] = [[5, 'Best blend I have had. In and out in forty minutes.'], [5, 'Booked from the car, chair was ready.'], [4, 'Great with the beard line. A bit busy on the weekend.'], [5, 'قصة نظيفة ودقيقة، وبدون انتظار.'], [5, 'הצבעתי על תספורת 7 וזה בדיוק מה שיצא.']]
const short = ['', 'Exactly what I asked for.', '', 'نظيف وسريع.', '', 'מדויק ונעים.', '']
const pack = (id: string, names: Person['known'], text: Person['known'], n: Pick<Package, 'price' | 'people' | 'extra' | 'minutes' | 'extraMinutes' | 'travel' | 'deposit' | 'place'>): Package => ({ id, name: names[0], nameAr: names[1], nameHe: names[2], text: text[0], textAr: text[1], textHe: text[2], active: true, ...n })
const packs = [
  pack('w1', ['The groom', 'العريس', 'החתן'], ['Cut, beard, hot towel and styling', 'قص ولحية ومنشفة ساخنة وتصفيف', 'תספורת, זקן, מגבת חמה ועיצוב'], { price: 350, people: 1, extra: 70, minutes: 75, extraMinutes: 25, travel: 150, deposit: 100, place: 'both' }),
  pack('w2', ['Groom and four friends', 'العريس وأربعة أصدقاء', 'החתן וארבעה חברים'], ['Everyone ready together, two barbers', 'الجميع جاهزون معاً، حلاقان', 'כולם מוכנים יחד, שני ספרים'], { price: 750, people: 5, extra: 70, minutes: 150, extraMinutes: 20, travel: 150, deposit: 200, place: 'both' }),
  pack('w3', ['The whole house', 'أهل البيت كلهم', 'כל הבית'], ['Groom, father, brothers and uncles at your home', 'العريس والأب والإخوة والأعمام في بيتك', 'חתן, אבא, אחים ודודים אצלכם בבית'], { price: 1200, people: 10, extra: 60, minutes: 240, extraMinutes: 15, travel: 0, deposit: 300, place: 'away' }),
]

/** A believable shop with two months behind it. Made-up people, used by `npm run dev` and the demo only. */
export async function sampleDatabase(now: Date, midday = false, p: Profile = main, pinHash = ''): Promise<Database> {
  const db = freshDatabase(randomCode(48)), s = db.settings
  let n = p.seed
  const rnd = () => (n = (n * 48271) % 2147483647) / 2147483647, pickOne = <T,>(l: readonly T[]) => l[Math.floor(rnd() * l.length)]
  if (midday) { // the demo shop is always open, wherever the viewer is
    const shift = ((14 - now.getUTCHours() + 36) % 24) - 12
    s.timezone = shift === 0 ? 'Etc/GMT' : `Etc/GMT${shift > 0 ? '-' : '+'}${Math.abs(shift)}`
  }
  db.checked = ['hours', 'services', 'share'] // sample shops are past the setup guide
  Object.assign(s, { phone: '059 000 0100', whatsapp: '059 000 0100', address: 'Main Street, next to the bakery', addressAr: 'الشارع الرئيسي، بجانب المخبز', addressHe: 'הרחוב הראשי, ליד המאפייה', shopName: p.names[0], shopNameAr: p.names[1], shopNameHe: p.names[2], area: p.area[0], areaAr: p.area[1], areaHe: p.area[2], lat: p.lat, lng: p.lng, about: p.about[0], aboutAr: p.about[1], aboutHe: p.about[2], queueOn: p.queue, mapsUrl: 'https://maps.google.com/?q=barber+shop', instagram: 'fadeline.sample' })
  if (p.team.length) db.barbers = p.team.map((x, k): Barber => ({ ...newBarber(), id: 'b' + (k + 1), name: x.name, nameAr: x.nameAr, nameHe: x.nameHe, specialty: x.known[0], specialtyAr: x.known[1], specialtyHe: x.known[2], weddings: !!x.weddings, photo: portrait(x.name) }))
  else {
    db.barbers.push({ ...db.barbers[0], id: 'b3', name: 'Yousef', nameAr: 'يوسف', nameHe: 'יוסף', specialty: 'Beards and hot towel', specialtyAr: 'لحى ومنشفة ساخنة', specialtyHe: 'זקן ומגבת חמה', commission: 45 })
    db.barbers.forEach((b, n) => { b.photo = portrait(['ahmad', 'second', 'yousef'][n]) })
    Object.assign(db.barbers[0], { weddings: true, bio: 'Cutting for eleven years. I like a clean neckline and a quiet morning.', bioAr: 'أحلق منذ أحد عشر عاماً. أحب خط الرقبة النظيف والصباح الهادئ.', bioHe: 'אחת עשרה שנה בכיסא. אוהב קו צוואר נקי ובוקר שקט.' }); db.barbers[2].weddings = true
  }
  for (const x of db.services) x.price = Math.round(x.price * p.price / 5) * 5
  db.packages = packs.slice(0, p.packages).map(x => ({ ...x, price: Math.round(x.price * p.price / 10) * 10 }))
  const product = (id: string, name: string, nameAr: string, nameHe: string, price: number, cost: number, stock: number): Product => ({ id, name, nameAr, nameHe, price, cost, stock, lowAt: 3, photo: '', active: true })
  db.products = [
    product('p1', 'Matte clay', 'كلاي مطفي', 'חימר מט', 45, 20, 14), product('p2', 'Daily shampoo', 'شامبو يومي', 'שמפו יומי', 38, 16, 9),
    product('p3', 'Beard oil', 'زيت لحية', 'שמן לזקן', 55, 24, 2), product('p4', 'Pocket comb', 'مشط جيب', 'מסרק כיס', 15, 4, 31),
  ]
  const hash = pinHash || await hashPin(DEMO_PIN)
  db.ownerPinHash = hash; db.ownerPinVersion = 1
  for (const b of db.barbers) { b.pinHash = hash; b.pinVersion = 1 }
  const { date: today, minute } = shopNow(now, s.timezone), day = weekday(today)
  s.hours = s.hours.map((h, i) => ({ ...h, closed: i === (day + 5) % 7, close: i === (day + 6) % 7 ? 1140 : h.close }))
  if (p.closed) s.hours = s.hours.map(h => ({ ...h, open: 1080, close: 1380 }))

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
  for (let back = p.days; back >= -9; back--) {
    const date = addDays(today, -back), hours = s.hours[weekday(date)]
    if (hours.closed) continue
    const free = [...db.customers]
    const rush = weekday(date) === (day + 4) % 7 ? 1.5 : 1
    for (const barber of db.barbers) {
      for (let start = hours.open + pickOne([0, 15, 30, 45]); start < hours.close - 60;) {
        const items = [pickOne([db.services[0], db.services[1], db.services[1], db.services[2], db.services[3]])], length = items[0].duration, hour = start / 60
        const demand = (hour > 16 ? .82 : hour > 12 ? .55 : .42) * rush * p.busy * (back < 0 ? Math.max(.12, .75 + back * .09) : 1) * (1 - back * .003)
        if (rnd() < demand) {
          const busyNow = back === 0 && start <= minute && start + length > minute
          if (!(back === 0 && start <= minute && start + length > minute && barber.id === db.barbers.at(-1)!.id)) {
            const b = make(date, start, barber.id, free.splice(Math.floor(rnd() ** 1.5 * free.length), 1)[0], items)
            if (back > 0 || (back === 0 && start + length <= minute)) settle(b); else if (busyNow) b.status = 'inChair'
            db.bookings.push(b)
          }
        }
        start += length + pickOne([0, 0, 15])
      }
    }
  }
  const say = (at: number[]) => db.bookings.filter(b => b.status === 'done').slice(-p.stars * 3).filter((_, i) => i % 3 === 0).slice(0, p.stars).forEach((b, i) => { const [rating, text] = p.id === 'main' ? said[i % said.length] : [at[i % at.length], short[i % short.length]] as const; b.reviewed = true; db.reviews.push({ id: newId(), bookingId: b.id, name: b.name.split(' ')[0], barberId: b.barberId, rating, text, createdAt: b.date + 'T15:00:00Z', status: 'shown' }) })
  const waiting = (i: number, mins: number, service: string) => db.queue.push({ id: newId(), code: randomCode(), name: people[i][i % 2], phone: db.customers[i].phone, lang: i % 2 ? 'ar' : 'en', serviceIds: [service], barberId: 'any', date: today, joinedAt: new Date(now.getTime() - mins * 60e3).toISOString(), status: 'waiting' })
  if (p.id !== 'main') { say([5, 5, 4, 5, 5]); if (p.queue) { waiting(17, 22, 'svc1'); waiting(3, 15, 'svc2'); waiting(9, 4, 'svc1') } return db }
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
  // Ahmad asks more for a fade and takes longer; fades are also sold five at a time; and two busy days are coming, the second for walk-ins.
  if (!p.team.length) {
    const fade = db.services[1], five = { visits: 5, price: fade.price * 4 }
    fade.pack = five; db.barbers[0].own = { [fade.id]: { price: fade.price + 20, duration: 60 } }
    db.giftCards.push({ id: newId(), code: randomCode(8), amount: five.price, balance: five.price * 3 / 5, name: db.customers[0].name, customerId: db.customers[0].id, method: 'cash', date: addDays(today, -40), createdAt: addDays(today, -40) + 'T12:00:00Z', pass: { serviceId: fade.id, name: fade.name, nameAr: fade.nameAr, nameHe: fade.nameHe, visits: 5, left: 3 } })
    s.dates = [3, 4].map(n => ({ date: addDays(today, n), open: 480, close: 1380, closed: false, rest: null, ...(n === 4 && { only: 'queue' as const }) }))
  }
  // Early afternoons are quiet, so they cost less; and one regular sent a friend who has been.
  if (!p.team.length) {
    s.quiet = [{ days: [0, 1, 2, 3], start: 720, end: 900, percent: 20 }]; s.friendOff = 20
    Object.assign(db.customers[9], { friendCode: randomCode(8), rewards: [{ id: newId(), amount: 20, date: addDays(today, -3) }] })
  }
  // Three weddings: one to answer, one with a price sent, one booked.
  const groom = (n: number, ahead: number, over: Partial<Wedding>): Wedding => { const c = db.customers[n], x = packs[over.people && over.people > 1 ? 1 : 0]; return { id: newId(), code: randomCode(), name: c.name, phone: c.phone, lang: 'en', packageId: x.id, pack: { id: x.id, name: x.name, nameAr: x.nameAr, nameHe: x.nameHe }, estimate: x.price, minutes: x.minutes, barberId: 'any', date: addDays(today, ahead), ready: 960, place: 'shop', address: '', people: 1, trial: false, note: '', status: 'new', offer: null, createdAt: now.toISOString(), ...over } }
  const booked = groom(20, 16, { status: 'accepted', people: 5, offer: { price: 750, deposit: 200, start: 780, end: 930, barberIds: ['b1', 'b3'], note: '', trial: null } })
  db.weddings = [groom(14, 23, { people: 6, estimate: 970, minutes: 170, place: 'away', address: 'Hill Road 12', trial: true, note: 'My father wants a hot shave.' }), groom(26, 40, { barberId: 'b1', status: 'offered', offer: { price: 350, deposit: 100, start: 870, end: 945, barberIds: ['b1'], note: '', trial: null } }), booked]
  clear(booked.date, 'b1', 780, 930); clear(booked.date, 'b3', 780, 930)
  db.bookings.push(make(booked.date, 780, 'b1', db.customers[20], [{ ...packs[1], duration: 150, active: true }], { wedding: booked.id, source: 'online', cut: null, note: '', deposit: { amount: 200, method: 'cash', date: today } }))
  db.blocks.push({ id: newId(), barberId: 'b3', date: booked.date, start: 780, end: 930, reason: booked.name, wedding: booked.id })
  // Ahmad has a day off coming, and works late once.
  const own = [9, 12].map(d => addDays(today, d)).map(d => s.hours[weekday(d)].closed ? addDays(d, 1) : d)
  clear(own[0], 'b1', 0, 1440); db.barbers[0].dates = [{ date: own[0], open: 0, close: 0, closed: true, rest: null }, { date: own[1], open: 720, close: 1200, closed: false, rest: null }]
  const later = addDays(today, 1), lunch = { start: 780, end: 825 }
  db.bookings = db.bookings.filter(b => !(b.date === later && b.barberId === 'b2' && b.start < lunch.end && b.end > lunch.start))
  db.blocks.push({ id: newId(), barberId: 'b2', date: later, ...lunch, reason: 'Lunch' })
  waiting(7, 14, 'svc1'); waiting(12, 6, 'svc3')
  say([])
  const fresh = db.bookings.filter(b => b.status === 'done').at(-1)!
  db.reviews.push({ id: newId(), bookingId: fresh.id, name: fresh.name.split(' ')[0], barberId: fresh.barberId, rating: 5, text: 'Asked for a low fade and got exactly that.', createdAt: now.toISOString(), status: 'pending' })
  db.messages = db.bookings.filter(b => b.status === 'booked').slice(0, 5).map((b, i) => ({ ...fromTemplate(db, i % 2 ? 'reminder' : 'confirm', b, 'https://your-shop.example/my'), id: newId(), to: b.customerId, createdAt: new Date(now.getTime() - i * 47 * 60e3).toISOString(), status: 'notSent' as const })).map(({ customerId: _, ...m }) => m)
  // Somebody who comes soon has said they will be late.
  const soon = db.bookings.filter(b => b.date === today && b.status === 'booked' && b.start > minute && b.start < minute + 180).sort((x, y) => x.start - y.start)[0]
  if (soon) soon.late = 10
  db.bookings.filter(b => b.source === 'online').forEach((b, i) => { const via = ([undefined, 'google', 'instagram', 'google', 'poster', undefined, 'instagram', 'google', 'back', 'friend', 'card'] as const)[i % 11]; if (via) b.via = via })
  // Goals for the month for two of the team. They show from the first finished visit on.
  db.barbers.slice(0, 2).forEach((b, k) => { b.goal = [16000, 14000][k] })
  // The till was counted on the last working days, once with a little missing.
  db.expenses[db.expenses.findIndex(e => e.date === today)].cash = true
  for (let back = 9; back >= 1; back--) {
    const date = addDays(today, -back), m = moneyOf(db, date), c = { date, at: date + 'T18:30:00Z', ...m, opening: 200, tipsIn: false, out: 0, expected: 0, counted: 0, left: 200, note: back === 3 ? 'Small change' : '' }
    if (!m.cash) continue
    c.expected = expectedIn(c); c.counted = c.expected - (back === 3 ? 10 : 0); (db.closings ??= []).push(c)
  }
  return db
}

/** Everything `npm run dev` and the demo start with: six open shops, one waiting for approval, and an admin. */
export async function sampleStore(now: Date, midday = false): Promise<[string, string][]> {
  const pinHash = await hashPin(DEMO_PIN), created = (days: number) => new Date(now.getTime() - days * 864e5).toISOString()
  const entry = (p: Profile, k: number): ShopEntry => ({ id: p.id, kind: p.kind, status: 'live', contact: { name: p.team[0]?.name ?? 'Ahmad', phone: `059 000 0${100 + k * 11}` }, createdAt: created(90 - k * 9), invite: '', ...(p.id === 'main' ? {} : { plan: plan(p, k) }) })
  const day = (n: number) => shopNow(new Date(now.getTime() + n * 864e5), 'Asia/Jerusalem').date
  const plan = (p: Profile, k: number): ShopPlan => { const id = p.kind === 'shop' ? 'shop' as const : 'solo' as const, per = k % 2 ? 'month' as const : 'year' as const, from = day([0, 12, -3, 5, 19, 9][k % 6]); return { id, per, until: from, payments: k % 3 === 1 ? [] : [{ at: created(20), amount: suggested.list.find(x => x.id === id)![per], per, from: day(-20) }] } }
  const door: Profile = { ...street[1], id: 'blue-door', seed: 8811, kind: 'shop', names: ['Blue Door', 'الباب الأزرق', 'הדלת הכחולה'], area: ['Mill Street', 'شارع الطاحونة', 'רחוב הטחנה'], about: ['', '', ''], price: 1, packages: 0, days: -1, busy: 0, stars: 0, queue: false, team: [who('Adnan', 'عدنان', 'עדנאן', ['', '', ''])] }
  const directory: Directory = { secret: randomCode(48), adminPinHash: pinHash, adminPinVersion: 1, shops: [...[main, ...street].map(entry), { ...entry(door, 7), status: 'waiting', createdAt: created(1), plan: { id: 'shop', per: 'month', until: '', payments: [] } }], plans: { ...suggested, set: true, how: 'Bank transfer, or ask us for a payment link.' }, log: [{ at: created(12), what: 'live', shop: 'late-chair' }, { at: created(26), what: 'live', shop: 'north-gate' }] }
  const shops = await Promise.all([main, ...street, door].map(async p => [p.id === 'main' ? 'db' : `s/${p.id}/db`, JSON.stringify(await sampleDatabase(now, midday, p, pinHash))] as [string, string]))
  return [['directory', JSON.stringify(directory)], ...shops]
}
