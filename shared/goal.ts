import type { Barber, Booking, Goal } from './types.ts'
import { dayFor } from './slots.ts'
import { addDays } from './time.ts'

/** How far a barber is this month. The same money as in the report: finished visits, tips apart. Nothing when the owner set no goal. */
export function goalOf(db: Parameters<typeof dayFor>[0] & { bookings: Booking[] }, b: Barber, today: string): Goal | null {
  if (!b.goal) return null
  const month = today.slice(0, 7), made = db.bookings.reduce((n, x) => n + (x.barberId === b.id && x.date.startsWith(month) && x.status === 'done' && x.payment ? x.payment.amount : 0), 0), left = Math.max(0, b.goal - made)
  let days = 0
  for (let d = today; d.startsWith(month); d = addDays(d, 1)) if (dayFor(db, b, d)) days++
  return { barberId: b.id, goal: b.goal, made, left, days, perDay: Math.ceil(left / Math.max(1, days)) }
}
