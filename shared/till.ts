import type { Barber, Booking, Closing, Expense, GiftCard, Sale, Settings, Till } from './types.ts'
import { buildReport } from './report.ts'
import { dayFor } from './slots.ts'
import { addDays, type Moment } from './time.ts'

interface Books { settings: Settings; barbers: Barber[]; bookings: Booking[]; sales: Sale[]; giftCards: GiftCard[]; expenses: Expense[]; closings?: Closing[] }

/** What came in on a day, way by way. `cash` is without tips: in some shops those never reach the till. */
export function moneyOf(db: Books, date: string): Pick<Till, 'cash' | 'tips' | 'card' | 'transfer' | 'spent'> {
  const { byMethod: m } = buildReport(db.bookings, [], date, date, db, true), tips = db.bookings.reduce((n, b) => n + (b.date === date && b.status === 'done' && b.payment?.method === 'cash' ? b.payment.tip : 0), 0)
  return { cash: m.cash - tips, tips, card: m.card, transfer: m.transfer, spent: db.expenses.reduce((n, e) => n + (e.cash && e.date === date ? e.amount : 0), 0) }
}
export const expectedIn = (t: { opening: number; cash: number; tips: number; tipsIn: boolean; spent: number; out: number }) => t.opening + t.cash + (t.tipsIn ? t.tips : 0) - t.spent - t.out

export function tillOf(db: Books, date: string, now: Moment): Till {
  const closing = db.closings?.find(c => c.date === date) ?? null, last = db.closings?.filter(c => c.date < date).sort((a, b) => b.date.localeCompare(a.date))[0]
  return {
    date, ...moneyOf(db, date), opening: closing?.opening ?? last?.left ?? 0, tipsIn: closing?.tipsIn ?? last?.tipsIn ?? true, closing,
    open: db.bookings.filter(b => b.date === date && (b.status === 'inChair' || (b.status === 'booked' && (date < now.date || b.end <= now.minute)))).length,
  }
}
/** Something was paid, undone or bought after the count. What was counted stays as it was. */
export const changedSince = (db: Books, c: Closing) => { const m = moneyOf(db, c.date); return expectedIn({ ...c, ...m }) !== c.expected || m.card !== c.card || m.transfer !== c.transfer }

/** The day that waits to be closed: yesterday if it was forgotten, today from half an hour before the last chair ends. Only for shops that count their till at all. */
export function toClose(db: Books, now: Moment): string {
  if (!db.closings?.length) return ''
  const waits = (date: string) => { const m = moneyOf(db, date); return !db.closings!.some(c => c.date === date) && !!(m.cash || m.tips || m.card || m.transfer) }, yesterday = addDays(now.date, -1)
  if (waits(yesterday)) return yesterday
  const ends = db.barbers.filter(b => b.active).flatMap(b => dayFor(db, b, now.date)?.end ?? [])
  return now.minute >= (ends.length ? Math.max(...ends) : 1200) - 30 && waits(now.date) ? now.date : ''
}

/** Notes and coins a shop counts, the biggest first. Without a list there is only the sum to type. */
export const pieces = (currency: string) => /^(₪|ILS|NIS)$/i.test(currency.trim()) ? [200, 100, 50, 20, 10, 5, 2, 1] : /^(\$|USD|€|EUR|£|GBP)$/i.test(currency.trim()) ? [100, 50, 20, 10, 5, 2, 1] : []
