/** Everything the app stores or sends. Times of day are minutes after midnight, shop-local. Dates are YYYY-MM-DD. */
export type Lang = 'en' | 'ar'
export interface DayHours { open: number; close: number; closed: boolean }

export interface Settings {
  shopName: string; shopNameAr: string
  about: string; aboutAr: string
  phone: string; whatsapp: string; instagram: string
  address: string; addressAr: string; mapsUrl: string
  currency: string; timezone: string; countryCode: string
  /** Index 0 is Sunday. */
  hours: DayHours[]
  slotMinutes: number; leadMinutes: number; daysAhead: number; cancelHours: number; maxActivePerPhone: number
  queueOn: boolean; loyaltyEvery: number; remindHours: number
  autoConfirm: boolean
  templates: Record<TemplateKey, string>; templatesAr: Record<TemplateKey, string>
  bookingUrl: string
}
export type TemplateKey = 'confirm' | 'reminder' | 'cancelled' | 'moved' | 'waitlist' | 'queue' | 'broadcast'

export interface Service { id: string; name: string; nameAr: string; duration: number; price: number; active: boolean }

export interface Barber {
  id: string; name: string; nameAr: string; specialty: string; specialtyAr: string; photo: string; active: boolean
  commission: number; hours: DayHours[] | null; serviceIds: string[] | null
  pinHash: string; pinVersion: number
}
export type PublicBarber = Omit<Barber, 'pinHash' | 'pinVersion' | 'commission'>
export type StaffBarber = Omit<Barber, 'pinHash'> & { hasPin: boolean }

export type BookingStatus = 'booked' | 'inChair' | 'done' | 'noshow' | 'cancelled'
export type PayMethod = 'cash' | 'card' | 'transfer'
export interface BookedItem { id: string; name: string; nameAr: string; price: number; duration: number }
/** `stamps` is what a free cut cost, so undoing it gives back exactly that. */
export interface Payment { amount: number; tip: number; method: PayMethod; free: boolean; stamps?: number }

export interface Booking {
  id: string; code: string; customerId: string; name: string; phone: string; lang: Lang
  items: BookedItem[]; barberId: string; date: string; start: number; end: number; price: number
  status: BookingStatus; source: 'online' | 'staff' | 'queue'; note: string
  createdAt: string; reminded: boolean; reminderTries?: number; reviewed: boolean; cancelledBy: '' | 'customer' | 'staff'
  payment: Payment | null
}
export interface Block { id: string; barberId: string; date: string; start: number; end: number; reason: string }
export interface QueueEntry {
  id: string; code: string; name: string; phone: string; lang: Lang; serviceIds: string[]; barberId: string
  date: string; joinedAt: string; status: 'waiting' | 'called' | 'served' | 'left'
}
export interface WaitEntry {
  id: string; name: string; phone: string; lang: Lang; serviceIds: string[]; barberId: string; date: string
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
export interface Photo { id: string; image: string; barberId: string; createdAt: string }

export interface Database {
  version: 3
  secret: string; ownerPinHash: string; ownerPinVersion: number
  settings: Settings; services: Service[]; barbers: Barber[]; bookings: Booking[]; blocks: Block[]
  queue: QueueEntry[]; waitlist: WaitEntry[]; customers: Customer[]; reviews: Review[]; messages: Message[]; photos: Photo[]
}

export interface QueueSummary { open: boolean; waiting: number; minutes: number }
export interface PublicConfig {
  settings: Omit<Settings, 'templates' | 'templatesAr'>
  services: Service[]; barbers: PublicBarber[]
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
  booking: Pick<Booking, 'code' | 'name' | 'phone' | 'items' | 'barberId' | 'date' | 'start' | 'end' | 'price' | 'status' | 'note' | 'reviewed'>
  loyalty: Loyalty; canChange: boolean
}
export interface QueuePlace { code: string; status: QueueEntry['status']; ahead: number; minutes: number; name: string }

export interface Session { role: 'owner' | 'barber'; barberId: string; name: string }
export interface StaffState {
  session: Session; settings: Settings; services: Service[]; barbers: StaffBarber[]
  bookings: Booking[]; blocks: Block[]; queue: QueueEntry[]; waitlist: WaitEntry[]; customers: Customer[]
  reviews: Review[]; messages: Message[]; photos: Photo[]; today: string; now: number; smsOn: boolean
}
export interface Report {
  revenue: number; tips: number; visits: number; noShows: number; cancelled: number; average: number
  byDay: { date: string; revenue: number; visits: number }[]
  byBarber: { barberId: string; revenue: number; tips: number; visits: number; commission: number }[]
  byService: { id: string; name: string; nameAr: string; count: number; revenue: number }[]
  /** [weekday 0-6][hour 0-23] = visits */
  heat: number[][]
  previousRevenue: number
}
