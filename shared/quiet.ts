import type { QuietHours, Settings } from './types.ts'
import { weekday } from './time.ts'

export const MAX_QUIET = 8

/** How much less a visit costs, in percent, when it starts at this time. A special day has its own crowd, so nothing comes off it. */
export function quietOff(s: Pick<Settings, 'quiet' | 'dates'>, date: string, start: number) {
  if (!s.quiet?.length || s.dates.some(d => d.date === date)) return 0
  const day = weekday(date)
  return Math.max(0, ...s.quiet.filter(q => q.days.includes(day) && start >= q.start && start < q.end).map(q => q.percent))
}

/** What was picked, at the price of that time. `full` is what it costs otherwise, so the next change starts from there. */
export function atQuiet<T extends { price: number; full?: number }>(items: T[], percent: number): T[] {
  return items.map(({ full, ...x }) => {
    const price = full ?? x.price, less = Math.round(price * (100 - percent) / 100)
    return (less < price ? { ...x, price: less, full: price } : { ...x, price }) as T
  })
}
export const sum = (items: { price: number }[]) => items.reduce((n, x) => n + x.price, 0)

/** The same visit at another time. It stays as agreed when the new price would be less than what was paid ahead. */
export function movedTo<T extends { price: number; full?: number }>(items: T[], percent: number, paid = 0): T[] {
  const next = atQuiet(items, percent)
  return sum(next) < paid ? items : next
}

/** The hours as the owner gave them, or null when they make no sense. A discount only: nothing here can raise a price. */
export function readQuiet(v: unknown): QuietHours[] | null {
  if (!Array.isArray(v) || v.length > MAX_QUIET) return null
  const whole = (n: unknown, min: number, max: number): n is number => Number.isInteger(n) && (n as number) >= min && (n as number) <= max
  const out = v.map(q => ({ days: Array.isArray(q?.days) ? [...new Set<number>(q.days)].sort((a, b) => a - b) : [], start: q?.start, end: q?.end, percent: q?.percent }))
  return out.every(q => q.days.length && q.days.every(d => whole(d, 0, 6)) && whole(q.start, 0, 1439) && whole(q.end, 1, 1440) && q.end > q.start && whole(q.percent, 5, 50)) ? out : null
}
