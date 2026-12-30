import type { Booking, Customer, Settings } from './types.ts'

/** The buttons a client has. Anyone later than that should talk to the shop. */
export const LATE = [5, 10, 15, 20]
/** The steps a barber has, in minutes. Nought is on time again. */
export const BEHIND = [5, 10, 15, 20, 30, 45, 60, 90]
/** People who start within this many minutes are told when a chair runs behind. Later than that, it will have changed. */
export const SOON = 180
/** On the day itself, from three hours before until half an hour after the start. */
export const maySayLate = (b: Pick<Booking, 'status' | 'date' | 'start'>, now: { date: string; minute: number }) => b.status === 'booked' && b.date === now.date && now.minute >= b.start - 180 && now.minute <= b.start + 30
export const behindOn = (barber: { behind?: { date: string; minutes: number } } | undefined, date: string) => barber?.behind?.date === date ? barber.behind.minutes : 0

/** Missed visits that still count. */
export const missed = (c?: Pick<Customer, 'noShows' | 'forgiven'> | null) => c ? Math.max(0, c.noShows - (c.forgiven ?? 0)) : 0
/** Whether a booking made online by this client is asked for a deposit. */
export const asksDeposit = (s: Pick<Settings, 'depositAsk' | 'depositMissed'>, c?: Pick<Customer, 'noShows' | 'forgiven'> | null) => s.depositAsk > 0 && missed(c) >= (s.depositMissed ?? 0)
