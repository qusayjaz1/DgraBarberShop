import type { Barber, Booking, Report } from './types.ts'
import { addDays, daysBetween, weekday } from './time.ts'

export function buildReport(all: Booking[], barbers: Pick<Barber, 'id' | 'commission'>[], from: string, to: string): Report {
  const span = daysBetween(from, to) + 1
  const inRange = all.filter(b => b.date >= from && b.date <= to)
  const done = inRange.filter(b => b.status === 'done' && b.payment)
  const sum = (list: Booking[], key: 'amount' | 'tip') => list.reduce((n, b) => n + b.payment![key], 0)
  const revenue = sum(done, 'amount')
  const heat = Array.from({ length: 7 }, () => Array<number>(24).fill(0))
  for (const b of done) heat[weekday(b.date)][Math.floor(b.start / 60)]++
  const services = new Map<string, Report['byService'][number]>()
  for (const b of done) {
    const listed = b.items.reduce((n, i) => n + i.price, 0)
    for (const i of b.items) {
      const row = services.get(i.id) ?? { id: i.id, name: i.name, nameAr: i.nameAr, count: 0, revenue: 0 }
      row.count++; row.revenue += listed ? b.payment!.amount * i.price / listed : 0
      services.set(i.id, row)
    }
  }
  const before = addDays(from, -span)
  return {
    revenue, tips: sum(done, 'tip'), visits: done.length, average: done.length ? revenue / done.length : 0,
    noShows: inRange.filter(b => b.status === 'noshow').length, cancelled: inRange.filter(b => b.status === 'cancelled').length,
    byDay: Array.from({ length: span }, (_, i) => {
      const date = addDays(from, i), list = done.filter(b => b.date === date)
      return { date, revenue: sum(list, 'amount'), visits: list.length }
    }),
    byBarber: barbers.map(b => {
      const list = done.filter(x => x.barberId === b.id), money = sum(list, 'amount')
      return { barberId: b.id, revenue: money, tips: sum(list, 'tip'), visits: list.length, commission: money * b.commission / 100 }
    }).sort((a, b) => b.revenue - a.revenue),
    byService: [...services.values()].map(s => ({ ...s, revenue: Math.round(s.revenue) })).sort((a, b) => b.revenue - a.revenue),
    heat, previousRevenue: sum(all.filter(b => b.date >= before && b.date < from && b.status === 'done' && b.payment), 'amount'),
  }
}
