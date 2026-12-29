/** Everything the app stores or sends. Times of day are minutes after midnight, shop-local. Dates are YYYY-MM-DD. */
export type Lang = 'en' | 'ar' | 'he'
export interface DayHours { open: number; close: number; closed: boolean }

export interface Settings {
  shopName: string; shopNameAr: string; shopNameHe: string
  about: string; aboutAr: string; aboutHe: string
  phone: string; whatsapp: string; instagram: string
  address: string; addressAr: string; addressHe: string; mapsUrl: string
  currency: string; timezone: string; countryCode: string
  /** Index 0 is Sunday. */
  hours: DayHours[]
  slotMinutes: number; leadMinutes: number; daysAhead: number; cancelHours: number; maxActivePerPhone: number
  queueOn: boolean; loyaltyEvery: number; remindHours: number
  autoConfirm: boolean
  templates: Record<TemplateKey, string>; templatesAr: Record<TemplateKey, string>; templatesHe: Record<TemplateKey, string>
  bookingUrl: string
}
export type TemplateKey = 'confirm' | 'reminder' | 'cancelled' | 'moved' | 'waitlist' | 'queue' | 'broadcast'

/** Texts the owner writes. An empty Arabic or Hebrew one shows the English. */
export interface Named { id: string; name: string; nameAr: string; nameHe: string }
export interface Service extends Named { duration: number; price: number; active: boolean }

/** One picture on the haircut wall. `art` names a drawing the app ships with; `photo` replaces it. */
export interface Style extends Named { art: string; photo: string; serviceId: string; active: boolean }
export type FadeHeight = 'low' | 'mid' | 'high'
export interface Cut extends Named { art: string; photo: string; fade: FadeHeight | '' }

export interface Barber extends Named {
  specialty: string; specialtyAr: string; specialtyHe: string; photo: string; active: boolean
  commission: number; hours: DayHours[] | null; serviceIds: string[] | null
  pinHash: string; pinVersion: number
}
export type PublicBarber = Omit<Barber, 'pinHash' | 'pinVersion' | 'commission'>
export type StaffBarber = Omit<Barber, 'pinHash'> & { hasPin: boolean }

export type BookingStatus = 'booked' | 'inChair' | 'done' | 'noshow' | 'cancelled'
export type PayMethod = 'cash' | 'card' | 'transfer'
export interface BookedItem extends Named { price: number; duration: number }
/** `stamps` is what a free cut cost, so undoing it gives back exactly that. */
export interface Payment { amount: number; tip: number; method: PayMethod; free: boolean; stamps?: number; /** The part of `amount` that came off a gift card. */ gift?: { code: string; amount: number } }

export interface Booking {
  id: string; code: string; customerId: string; name: string; phone: string; lang: Lang
  items: BookedItem[]; barberId: string; date: string; start: number; end: number; price: number
  status: BookingStatus; source: 'online' | 'staff' | 'queue'; note: string
  createdAt: string; reminded: boolean; reminderTries?: number; reviewed: boolean; cancelledBy: '' | 'customer' | 'staff'
  payment: Payment | null; cut: Cut | null
  /** Shared by people who came together, and by the dates of one standing appointment. */
  group?: string; series?: string
}
export interface Block { id: string; barberId: string; date: string; start: number; end: number; reason: string; /** Shared by the days of one time off. */ range?: string }
export interface QueueEntry {
  id: string; code: string; name: string; phone: string; lang: Lang; serviceIds: string[]; barberId: string
  date: string; joinedAt: string; status: 'waiting' | 'called' | 'served' | 'left'
}
export interface WaitEntry {
  id: string; name: string; phone: string; lang: Lang; serviceIds: string[]; /** Minutes in one stretch, when a group needs more than the services add up to. */ length?: number; barberId: string; date: string
  createdAt: string; status: 'waiting' | 'notified'
}
export interface Customer {
  id: string; name: string; phone: string; note: string; visits: number; noShows: number; spent: number
  stamps: number; firstAt: string; lastAt: string; blocked: boolean
}
export interface Review {
  id: string; bookingId: string; name: string; barberId: string; rating: number; text: string
  createdAt: string; status: 'pending' | 'shown' | 'hidden'
}
export interface Message {
  id: string; to: string; name: string; kind: TemplateKey | 'manual'; text: string; createdAt: string
  status: 'sent' | 'failed' | 'notSent'
}
export interface Product extends Named { price: number; cost: number; stock: number; lowAt: number; photo: string; active: boolean }
export interface SoldItem extends Named { price: number; cost: number; qty: number }
export interface Sale { id: string; date: string; createdAt: string; items: SoldItem[]; amount: number; method: PayMethod; barberId: string; bookingId: string }
export interface GiftCard { id: string; code: string; amount: number; balance: number; name: string; method: PayMethod; date: string; createdAt: string; /** Who sold it. Empty for the owner. */ barberId?: string }
export interface Expense { id: string; date: string; amount: number; label: string }
export interface Photo { id: string; image: string; barberId: string; createdAt: string }

export interface Database {
  version: 4
  secret: string; ownerPinHash: string; ownerPinVersion: number
  settings: Settings; services: Service[]; barbers: Barber[]; bookings: Booking[]; blocks: Block[]
  queue: QueueEntry[]; waitlist: WaitEntry[]; customers: Customer[]; reviews: Review[]; messages: Message[]; photos: Photo[]
  styles: Style[]; products: Product[]; sales: Sale[]; giftCards: GiftCard[]; expenses: Expense[]
}

export interface QueueSummary { open: boolean; waiting: number; minutes: number }
export interface PublicConfig {
  settings: Omit<Settings, 'templates' | 'templatesAr' | 'templatesHe'>
  services: Service[]; barbers: PublicBarber[]; styles: Style[]; products: (Omit<Product, 'cost' | 'stock' | 'lowAt' | 'active'> & { inStock: boolean })[]
  reviews: Pick<Review, 'id' | 'name' | 'barberId' | 'rating' | 'text' | 'createdAt'>[]
  rating: { average: number; count: number }
  /** First bookable time per barber, for the shortest service they offer. */
  nextFree: Record<string, { date: string; start: number } | null>
  photos: Photo[]; queue: QueueSummary; today: string; now: number; needsSetup: boolean; smsOn: boolean
}
export interface Slot { start: number; barberIds: string[] }
export interface DayInfo { date: string; state: 'open' | 'few' | 'full' | 'closed' }
export interface Loyalty { every: number; stamps: number; free: boolean }
export interface CustomerBooking {
  booking: Pick<Booking, 'code' | 'name' | 'phone' | 'items' | 'barberId' | 'date' | 'start' | 'end' | 'price' | 'status' | 'note' | 'reviewed' | 'cut'>
  /** Everyone who came along, this person included. Empty for someone on their own. */
  party: Pick<Booking, 'code' | 'name' | 'date' | 'start' | 'end' | 'items' | 'price' | 'status'>[]; /** How long the ones still booked take together. */ partyMinutes: number
  loyalty: Loyalty; canChange: boolean
}
export interface QueuePlace { code: string; status: QueueEntry['status']; ahead: number; minutes: number; name: string }

export interface Session { role: 'owner' | 'barber'; barberId: string; name: string }
export interface StaffState {
  session: Session; settings: Settings; services: Service[]; barbers: StaffBarber[]
  bookings: Booking[]; blocks: Block[]; queue: QueueEntry[]; waitlist: WaitEntry[]; customers: Customer[]
  reviews: Review[]; messages: Message[]; photos: Photo[]
  styles: Style[]; products: Product[]; sales: Sale[]; giftCards: GiftCard[]; expenses: Expense[]; /** Money that came in today, by whatever way. */ taken: number; today: string; now: number; smsOn: boolean
}
export interface Report {
  revenue: number; tips: number; visits: number; noShows: number; cancelled: number; average: number
  byDay: { date: string; revenue: number; visits: number }[]
  byBarber: { barberId: string; revenue: number; tips: number; visits: number; commission: number }[]
  byService: (Named & { count: number; revenue: number })[]
  /** [weekday 0-6][hour 0-23] = visits */
  heat: number[][]
  previousRevenue: number
  /** Takings by how they were paid: visits, tips, products and gift cards sold. Paying with a gift card is not new money. */
  byMethod: Record<PayMethod, number>
  products: number; productCost: number; giftSold: number; giftUsed: number; expenses: number
  /** What stays with the shop: visits and products, less product cost, barbers' share and expenses. Owner only. */
  kept: number
}
