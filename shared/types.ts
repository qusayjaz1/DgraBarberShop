/** Everything the app stores or sends. Times of day are minutes after midnight, shop-local. Dates are YYYY-MM-DD. */
export type Lang = 'en' | 'ar' | 'he'
export interface DayHours { open: number; close: number; closed: boolean; /** A break inside the day, every week. Customers are never offered it. */ rest?: { start: number; end: number } | null }
/** One date that does not follow the week: off, open at other hours, or open on a day that is normally closed. */
/** `only` is the shop's: bookings and no line, or the line and no bookings online. */
export interface DateHours extends DayHours { date: string; only?: 'bookings' | 'queue'; /** A day of Ramadan at the shop: when the sun goes down. Its break is the break of every chair. */ iftar?: number; /** Barbers with a week of their own work the shop's hours on this day. */ all?: boolean }

/** Hours with few clients, on these days of the week, when a booked visit costs less. */
export interface QuietHours { days: number[]; start: number; end: number; percent: number }

export interface Settings {
  shopName: string; shopNameAr: string; shopNameHe: string
  about: string; aboutAr: string; aboutHe: string
  phone: string; whatsapp: string; instagram: string
  address: string; addressAr: string; addressHe: string; mapsUrl: string
  currency: string; timezone: string; countryCode: string
  /** Index 0 is Sunday. */
  hours: DayHours[]; dates: DateHours[]
  /** Town or part of town, and the spot on the map, so people can find the shop among others. */
  area: string; areaAr: string; areaHe: string; lat: number | null; lng: number | null
  slotMinutes: number; leadMinutes: number; daysAhead: number; cancelHours: number; maxActivePerPhone: number
  queueOn: boolean; loyaltyEvery: number; remindHours: number
  /** Weeks after a visit when a phone is asked about the next one. 0 is never. */
  againWeeks: number
  /** Weeks after that question when someone who did not come is asked once more. 0 is never. */
  backWeeks: number
  /** Where a review on Google is written. The same for everybody, never only for the happy ones. */
  googleReview: string
  /** Asked ahead for a booking made online, and how to pay it. 0 is no deposit. The money goes to the shop directly, never through the app. */
  /** Missed visits after which that deposit is asked for. Nought asks everyone. */
  depositMissed?: number
  depositAsk: number; depositLink: string; depositHow: string; depositHowAr: string; depositHowHe: string
  autoConfirm: boolean
  quiet?: QuietHours[]
  /** What comes off a client's next visit after somebody they sent has been. Nought is off. */
  friendOff?: number
  templates: Record<TemplateKey, string>; templatesAr: Record<TemplateKey, string>; templatesHe: Record<TemplateKey, string>
  bookingUrl: string
}
export type TemplateKey = 'confirm' | 'reminder' | 'cancelled' | 'moved' | 'waitlist' | 'queue' | 'broadcast' | 'offer'

/** Texts the owner writes. An empty Arabic or Hebrew one shows the English. */
export interface Named { id: string; name: string; nameAr: string; nameHe: string }
export interface Service extends Named { duration: number; price: number; active: boolean; /** Visits sold together at the desk, on one card. */ pack?: { visits: number; price: number } }

/** One picture on the haircut wall. `art` names a drawing the app ships with; `photo` replaces it. */
export interface Style extends Named { art: string; photo: string; serviceId: string; active: boolean }
export type FadeHeight = 'low' | 'mid' | 'high'
export interface Cut extends Named { art: string; photo: string; fade: FadeHeight | '' }

export interface Barber extends Named {
  specialty: string; specialtyAr: string; specialtyHe: string; photo: string; active: boolean
  commission: number; hours: DayHours[] | null; serviceIds: string[] | null
  /** What this barber asks and needs for a service, where it is not what the shop's list says. */
  own?: Record<string, { price?: number; duration?: number }>
  bio: string; bioAr: string; bioHe: string
  dates: DateHours[]
  /** For people who work every other week: this week's hours take over in the week of `otherFrom` and every second week after. */
  otherWeek: DayHours[] | null; otherFrom: string
  /** Minutes kept free between clients. */
  gap: number; /** Not offered to customers online for now. */ paused: boolean
  /** Set by the owner: may change their own days; may work when the shop is closed. */
  ownsHours: boolean; anyHours: boolean
  weddings: boolean
  /** How many minutes this chair runs behind, said by hand and true for that day only. */
  behind?: { date: string; minutes: number }
  /** What the owner hopes this chair brings in a month, tips apart. */
  goal?: number
  pinHash: string; pinVersion: number
}
export type PublicBarber = Omit<Barber, 'pinHash' | 'pinVersion' | 'commission' | 'ownsHours' | 'behind' | 'goal'>
export type StaffBarber = Omit<Barber, 'pinHash'> & { hasPin: boolean }

export type BookingStatus = 'booked' | 'inChair' | 'done' | 'noshow' | 'cancelled'
export type PayMethod = 'cash' | 'card' | 'transfer'
export interface BookedItem extends Named { price: number; duration: number; /** What it costs outside the quiet hours, when it was booked for less. */ full?: number }
/** `stamps` is what a free cut cost, so undoing it gives back exactly that. */
export interface Payment { amount: number; tip: number; method: PayMethod; free: boolean; stamps?: number; /** The part of `amount` that came off a gift card. */ gift?: { code: string; amount: number; /** One visit off a prepaid card. */ visit?: boolean }; /** What came off for a friend they sent. `amount` is what is left. */ reward?: number }

export interface Booking {
  id: string; code: string; customerId: string; name: string; phone: string; lang: Lang
  items: BookedItem[]; barberId: string; date: string; start: number; end: number; price: number
  status: BookingStatus; source: 'online' | 'staff' | 'queue'; note: string
  createdAt: string; reminded: boolean; reminderTries?: number; reviewed: boolean; cancelledBy: '' | 'customer' | 'staff'
  payment: Payment | null; cut: Cut | null
  /** Shared by people who came together, and by the dates of one standing appointment. */
  group?: string; series?: string
  /** Phones that asked to be told about this booking, and whether the evening before was. */
  push?: string[]; eve?: boolean; /** Asked about the next visit, and once more later. */ again?: boolean; back?: boolean
  /** The link this was booked through. */
  via?: Via
  /** The link of whoever sent them, on their first visit here, and what it was worth then. */
  friend?: { code: string; amount: number }
  /** A picture the customer showed the barber. Private: kept under `pic/`, never under a public address. */
  picture?: string
  /** Would come sooner, and the last time that was offered. */
  sooner?: boolean; earlier?: { date: string; start: number }
  /** Minutes the client says they will be late. It moves nothing. */
  late?: number; /** What they were last told the chair runs behind. */ told?: number
  /** A deposit asked for online, and whether the customer says it is paid. Only `deposit` below is money. */
  due?: number; saidPaid?: boolean
  /** The wedding request this came from, and money paid ahead for it. */
  wedding?: string; /** The trial cut that goes with that wedding. */ trialOf?: string; deposit?: { amount: number; method: PayMethod; date: string }
}
/** Links that count what comes through them. `back` is a notification about the next cut, `friend` a client's own link, `card` a before-and-after picture. */
export type Via = 'google' | 'instagram' | 'poster' | 'friend' | 'card' | 'back'
/** A finished cut, saved so it can be done again. The picture is private, like the one on a booking. */
export interface SavedCut { id: string; bookingId: string; date: string; barberId: string; name: string; styleId: string; fade: FadeHeight | ''; serviceIds: string[] }
export type CutShown = Omit<SavedCut, 'bookingId'> & { image: string }
export interface Pictures { wanted: string; cuts: CutShown[] }
export interface Block { id: string; barberId: string; date: string; start: number; end: number; reason: string; /** Shared by the days of one time off. */ range?: string; /** The other barbers of a wedding. */ wedding?: string }
/** Someone booked in time that a change would take away. */
export interface AffectedBooking { id: string; name: string; date: string; start: number; end: number; barberId: string }
export interface QueueEntry {
  id: string; code: string; name: string; phone: string; lang: Lang; serviceIds: string[]; barberId: string
  date: string; joinedAt: string; status: 'waiting' | 'called' | 'served' | 'left'
  push?: string[]; /** Knows they are first in line. */ nextTold?: boolean
}
export interface WaitEntry {
  id: string; name: string; phone: string; lang: Lang; serviceIds: string[]; /** Minutes in one stretch, when a group needs more than the services add up to. */ length?: number; /** One service for each person, so the time can follow the barber. */ each?: string[]; barberId: string; date: string
  createdAt: string; status: 'waiting' | 'notified'; push?: string[]
}
export interface Customer {
  id: string; name: string; phone: string; note: string; visits: number; noShows: number; spent: number
  stamps: number; firstAt: string; lastAt: string; blocked: boolean
  /** Missed visits the owner lets go of. They stay counted in `noShows`. */
  forgiven?: number
  cuts?: SavedCut[]; /** The day they were asked for a Google review. */ askedGoogle?: string
  /** Their own link for friends, and what those friends brought. `id` is the friend's visit, `used` the one it came off. */
  friendCode?: string; rewards?: { id: string; amount: number; date: string; used?: string }[]
}
export interface Review {
  id: string; bookingId: string; name: string; barberId: string; rating: number; text: string
  createdAt: string; status: 'pending' | 'shown' | 'hidden'
}
export interface Message {
  id: string; to: string; name: string; kind: TemplateKey | 'manual' | 'tomorrow' | 'next' | 'again' | 'back' | 'google' | 'earlier' | 'deposit' | 'friend' | 'behind' | 'ontime'; text: string; createdAt: string
  status: 'sent' | 'failed' | 'notSent'; /** It went as a notification, not as a text. */ by?: 'push'
}
export interface Product extends Named { price: number; cost: number; stock: number; lowAt: number; photo: string; active: boolean }
export interface SoldItem extends Named { price: number; cost: number; qty: number }
export interface Sale { id: string; date: string; createdAt: string; items: SoldItem[]; amount: number; method: PayMethod; barberId: string; bookingId: string }
export interface GiftCard { id: string; code: string; amount: number; balance: number; name: string; method: PayMethod; date: string; createdAt: string; /** Who sold it. Empty for the owner. */ barberId?: string
  /** A prepaid card: so many visits for one service, with no last date. `balance` is what the visits left are worth. */
  pass?: Omit<Named, 'id'> & { serviceId: string; visits: number; left: number }; /** Whose it is, when a phone number was given. */ customerId?: string
  /** What was given back in money, on the day it happened. */
  refunds?: { date: string; amount: number; method: PayMethod }[] }
/** What the desk needs to use a client's prepaid card. */
export interface PassHint { code: string; customerId: string; serviceId: string; visits: number; left: number }
export interface Expense { id: string; date: string; amount: number; label: string; /** Paid with cash from the till. */ cash?: boolean }
/** A day's money as it stands now, before it is counted. `open` is visits that should have been finished. */
export interface Till { date: string; opening: number; cash: number; tips: number; tipsIn: boolean; card: number; transfer: number; spent: number; open: number; closing: Closing | null }
/** A day that was counted. `expected` is what should have been there then; it does not follow later changes. */
export interface Closing { date: string; at: string; opening: number; cash: number; tips: number; /** Whether cash tips go into the till. */ tipsIn: boolean; card: number; transfer: number; spent: number; /** Taken out before the count. */ out: number; expected: number; counted: number; /** Stays for the next day. */ left: number; note: string }
export interface Photo { id: string; image: string; barberId: string; createdAt: string }

/** What a shop offers a groom. `people` are included in the price; each one more costs `extra` and takes `extraMinutes`. */
export interface Package extends Named {
  text: string; textAr: string; textHe: string
  price: number; people: number; extra: number; minutes: number; extraMinutes: number; travel: number; deposit: number
  place: 'shop' | 'away' | 'both'; active: boolean
}
export interface Offer { price: number; deposit: number; start: number; end: number; /** The first one leads and is paid for it. */ barberIds: string[]; note: string; trial: { date: string; start: number } | null }
export interface Wedding {
  id: string; code: string; name: string; phone: string; lang: Lang; packageId: string; pack: Named; estimate: number; minutes: number
  barberId: string; date: string; /** When the groom has to be ready. */ ready: number; place: 'shop' | 'away'; address: string; people: number; trial: boolean; note: string
  status: 'new' | 'offered' | 'accepted' | 'declined' | 'cancelled'; offer: Offer | null; createdAt: string; push?: string[]
}
export type WeddingView = Omit<Wedding, 'id' | 'phone' | 'lang' | 'push'>

export interface Database {
  version: 7
  secret: string; ownerPinHash: string; ownerPinVersion: number
  settings: Settings; services: Service[]; barbers: Barber[]; bookings: Booking[]; blocks: Block[]
  queue: QueueEntry[]; waitlist: WaitEntry[]; customers: Customer[]; reviews: Review[]; messages: Message[]; photos: Photo[]
  styles: Style[]; products: Product[]; sales: Sale[]; giftCards: GiftCard[]; expenses: Expense[]; closings?: Closing[]
  packages: Package[]; weddings: Wedding[]
  /** Phones of the staff that take notifications. `v` is the PIN they signed in with, so a new PIN ends them. */
  staffPush?: { id: string; who: string; v: number }[]
  /** What the owner said is right as it is: steps of the setup guide, and example barbers who are real after all. */
  checked?: string[]
}

/** What a new shop fills in before customers get the link. */
export type GuideStep = 'contact' | 'hours' | 'services' | 'team' | 'share'
export interface Guide { done: GuideStep[]; /** Barbers every new shop starts with, who are not real people. */ examples: string[] }

export interface QueueSummary { open: boolean; waiting: number; minutes: number }
export interface PublicConfig {
  settings: Omit<Settings, 'templates' | 'templatesAr' | 'templatesHe'>
  services: Service[]; barbers: PublicBarber[]; styles: Style[]; products: (Omit<Product, 'cost' | 'stock' | 'lowAt' | 'active'> & { inStock: boolean })[]
  reviews: Pick<Review, 'id' | 'name' | 'barberId' | 'rating' | 'text' | 'createdAt'>[]
  rating: { average: number; count: number }
  /** First bookable time per barber, for the shortest service they offer. */
  nextFree: Record<string, { date: string; start: number } | null>
  photos: Photo[]; queue: QueueSummary; today: string; now: number; needsSetup: boolean; smsOn: boolean
  /** False while a shop waits for approval or is paused: it can be looked at, not booked. */
  live: boolean; shops: number; packages: Package[]
  ratings: Record<string, { average: number; count: number }>
}
export interface Slot { start: number; barberIds: string[] }
export interface DayInfo { date: string; state: 'open' | 'few' | 'full' | 'closed' | /** Walk-ins only. */ 'queue' }
export interface Loyalty { every: number; stamps: number; free: boolean }
export interface CustomerBooking {
  booking: Pick<Booking, 'code' | 'name' | 'phone' | 'items' | 'barberId' | 'date' | 'start' | 'end' | 'price' | 'status' | 'note' | 'reviewed' | 'cut'>
  /** Everyone who came along, this person included. Empty for someone on their own. */
  party: Pick<Booking, 'code' | 'name' | 'date' | 'start' | 'end' | 'items' | 'price' | 'status'>[]; /** How long the ones still booked take together. */ partyMinutes: number
  loyalty: Loyalty; canChange: boolean
  /** What a friend is worth, this client's own link, and what is still to come off. Null when the shop does not do it. */
  friend: { off: number; code: string; waiting: number[] } | null
  /** Null when nothing was asked. */
  deposit: { amount: number; state: 'due' | 'said' | 'paid' } | null
  /** Minutes they said they will be late. Null when it is not the time to say so. */
  late: number | null; /** How many minutes the chair runs behind today. */ behind: number
  /** Whether they want to hear of an earlier chair. Null when that cannot be offered. */
  /** Whether they sent the barber a picture, and how many finished cuts are saved for them. */
  picture: boolean; cuts: number
  sooner: boolean | null; /** One that is free right now. */ earlier: { date: string; start: number } | null
}
/** Someone whose visit starts later because the chair runs behind. `told` is whether their phone showed it. */
export interface BehindClient { id: string; name: string; customerId: string; lang: Lang; start: number; told: boolean; /** The same words, in their language, to send by hand. */ text: string }
/** What the owner can take away: every list, without anything that opens a door. */
export type CopyBooking = Pick<Booking, 'id' | 'date' | 'start' | 'end' | 'name' | 'phone' | 'items' | 'barberId' | 'price' | 'status' | 'source' | 'note' | 'payment' | 'deposit' | 'lang' | 'createdAt' | 'cancelledBy' | 'group' | 'series'>
export interface CopyMonth { bookings: CopyBooking[]; sales: Sale[] }
export interface ShopCopy extends CopyMonth {
  customers: Pick<Customer, 'name' | 'phone' | 'visits' | 'noShows' | 'spent' | 'stamps' | 'firstAt' | 'lastAt' | 'note' | 'blocked' | 'forgiven' | 'friendCode' | 'rewards'>[]
  services: Service[]; barbers: Omit<Barber, 'pinHash' | 'pinVersion' | 'behind'>[]; products: Product[]; styles: Style[]; packages: Package[]
  giftCards: GiftCard[]; expenses: Expense[]; closings: Closing[]
  /** Older months, to be asked for one at a time so no answer gets too big. */
  months: string[]
}
export interface QueuePlace { code: string; status: QueueEntry['status']; ahead: number; minutes: number; name: string }

export interface Session { role: 'owner' | 'barber'; barberId: string; name: string }
/** `days` is how many are left to work this month, today included, and `perDay` what each of them would have to bring. */
export interface Goal { barberId: string; goal: number; made: number; left: number; days: number; perDay: number }
export interface StaffState {
  session: Session; settings: Settings; services: Service[]; barbers: StaffBarber[]
  bookings: Booking[]; blocks: Block[]; queue: QueueEntry[]; waitlist: WaitEntry[]; customers: Customer[]
  reviews: Review[]; messages: Message[]; photos: Photo[]
  styles: Style[]; products: Product[]; sales: Sale[]; giftCards: GiftCard[]; passes: PassHint[]; expenses: Expense[]; /** Money that came in today, by whatever way. */ taken: number; today: string; now: number; smsOn: boolean
  packages: Package[]; weddings: Wedding[]; live: boolean; plan: OwnerPlan | null
  /** Days that were counted, and the day that waits for it. Owner only. */
  closings: (Closing & { changed: boolean })[]; toClose: string
  /** How the month goes for everyone who has a goal. A barber only gets their own. */
  goals: Goal[]
  /** Owner only, and nothing once everything is filled in. */
  guide: Guide | null
}
export interface Report {
  revenue: number; tips: number; visits: number; noShows: number; cancelled: number; average: number
  byDay: { date: string; revenue: number; visits: number }[]
  byBarber: { barberId: string; revenue: number; tips: number; visits: number; commission: number }[]
  byService: (Named & { count: number; revenue: number })[]
  /** [weekday 0-6][hour 0-23] = visits */
  heat: number[][]
  previousRevenue: number
  /** Online bookings for these days that were not cancelled, by the link they came through. Owner only. */
  byVia: Record<Via | 'other', number>
  /** Takings by how they were paid: visits, tips, products and gift cards sold. Paying with a gift card is not new money. */
  byMethod: Record<PayMethod, number>
  products: number; productCost: number; /** Deposits kept from weddings that did not happen. */ deposits: number; giftSold: number; giftUsed: number; expenses: number
  /** What stays with the shop: visits and products, less product cost, barbers' share and expenses. Owner only. */
  kept: number
}

// --- many shops ------------------------------------------------------------------------------------------------

/** A shop with a team, someone working alone, or someone who does weddings. */
export type ShopKind = 'shop' | 'solo' | 'wedding'
export type ShopStatus = 'waiting' | 'live' | 'paused'
export interface ShopEntry { id: string; kind: ShopKind; status: ShopStatus; contact: { name: string; phone: string }; createdAt: string; /** Lets an owner without a PIN make one. */ invite: string; /** What it pays for being here. The first shop, and any from before there were plans, have none. */ plan?: ShopPlan }
export type PlanId = 'solo' | 'shop' | 'house'
export type Per = 'month' | 'year'
export interface PlanPrice { id: PlanId; /** Nought for any number. */ barbers: number; month: number; year: number }
/** `set` is false until the admin has saved prices, and then no price is shown to anyone. `how` tells an owner how to pay. */
export interface Plans { set: boolean; currency: string; trialDays: number; how: string; list: PlanPrice[] }
/** `until` is the last day that is free or paid, and empty while the shop waits for approval. */
export interface ShopPlan { id: PlanId; per: Per; until: string; payments: { at: string; amount: number; per: Per; /** The last day before this payment, to go back to. */ from: string }[] }
export type Standing = 'waiting' | 'trial' | 'paid' | 'due'
/** What an owner sees of it. */
export interface OwnerPlan { id: PlanId; per: Per; until: string; standing: Standing; price: number; currency: string; barbers: number; how: string; plans: PlanPrice[] }
export interface Directory {
  plans?: Plans
  secret: string; adminPinHash: string; adminPinVersion: number; shops: ShopEntry[]
  /** What the admin did, newest first. */
  log: { at: string; what: ShopStatus | 'added' | 'invite' | 'removed' | 'paid' | 'unpaid'; shop: string }[]
}
/** What anyone may know about a shop without opening it. */
export interface ShopCard extends Named {
  kind: ShopKind; area: string; areaAr: string; areaHe: string; about: string; aboutAr: string; aboutHe: string; currency: string
  lat: number | null; lng: number | null; today: string
  barbers: number; faces: (Named & { photo: string; weddings: boolean; next: { date: string; start: number } | null })[]; from: number; rating: { average: number; count: number }
  next: { date: string; start: number } | null; open: boolean; queue: QueueSummary; weddingFrom: number; art: string[]
  /** Names of services and cuts in every language, to search in. */
  words: string
}
export interface WeddingShop { shop: ShopCard; packages: Package[]; barbers: (Named & { photo: string; specialty: string; specialtyAr: string; specialtyHe: string; free: boolean | null })[] }
export interface AdminShop extends ShopEntry, Omit<Named, 'id'> { barbers: number; bookings: number; hasOwner: boolean; broken: boolean }
export interface AdminState { shops: AdminShop[]; log: Directory['log']; plans: Plans; today: string }
