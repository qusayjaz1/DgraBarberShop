import type { Barber, Booking, Expense, GiftCard, PayMethod, Report, Sale } from './types.ts'
import { addDays, daysBetween, realDay, weekday } from './time.ts'
import { vias } from './via.ts'

export interface Counter { sales: Sale[]; giftCards: GiftCard[]; expenses: Expense[] }

/** A barber's own report says nothing about what the shop pays or keeps. */
export function buildReport(all: Booking[], barbers: Pick<Barber, 'id' | 'commission'>[], from: string, to: string, counter: Counter, owner: boolean): Report {
  const within = <T extends { date: string }>(list: T[]) => list.filter(x => x.date >= from && x.date <= to), total = (list: { amount: number }[]) => list.reduce((n, x) => n + x.amount, 0)
  const sales = within(counter.sales), cards = within(counter.giftCards), expenses = total(within(counter.expenses)), byMethod: Record<PayMethod, number> = { cash: 0, card: 0, transfer: 0 }
  const span = daysBetween(from, to) + 1
  const inRange = all.filter(b => b.date >= from && b.date <= to)
  const done = inRange.filter(b => b.status === 'done' && b.payment)
  const sum = (list: Booking[], key: 'amount' | 'tip') => list.reduce((n, b) => n + b.payment![key], 0)
  const revenue = sum(done, 'amount')
  const heat = Array.from({ length: 7 }, () => Array<number>(24).fill(0))
  for (const b of done) { const at = realDay(b.date, b.start); heat[weekday(at.date)][Math.floor(at.minute / 60)]++ }
  const services = new Map<string, Report['byService'][number]>()
  for (const b of done) {
    const listed = b.items.reduce((n, i) => n + i.price, 0)
    for (const i of b.items) {
      const row = services.get(i.id) ?? { id: i.id, name: i.name, nameAr: i.nameAr, nameHe: i.nameHe, count: 0, revenue: 0 }
      row.count++; row.revenue += listed ? b.payment!.amount * i.price / listed : 0
      services.set(i.id, row)
    }
  }
  const before = addDays(from, -span)
  const byBarber = barbers.map(b => {
    const list = done.filter(x => x.barberId === b.id), money = sum(list, 'amount')
    return { barberId: b.id, revenue: money, tips: sum(list, 'tip'), visits: list.length, commission: money * b.commission / 100 }
  }).sort((a, b) => b.revenue - a.revenue)
  for (const { payment: p, deposit: d } of done) byMethod[p!.method] += p!.amount - (p!.gift?.amount ?? 0) - (d?.amount ?? 0) + p!.tip
  for (const x of [...sales, ...cards]) byMethod[x.method] += x.amount
  // Money given back for a card leaves the till on the day it is given back.
  const back = within(counter.giftCards.flatMap(g => g.refunds ?? []))
  for (const x of back) byMethod[x.method] -= x.amount
  // A deposit is money in the till on the day it is paid. It becomes income with the visit, or when the visit never happens and the shop keeps it.
  for (const { deposit: d } of all) if (d && d.date >= from && d.date <= to) byMethod[d.method] += d.amount
  const deposits = inRange.filter(b => b.status === 'cancelled' || b.status === 'noshow').reduce((n, b) => n + (b.deposit?.amount ?? 0), 0)
  const products = total(sales), productCost = owner ? sales.reduce((n, x) => n + x.items.reduce((m, i) => m + i.cost * i.qty, 0), 0) : 0
  return {
    revenue, tips: sum(done, 'tip'), visits: done.length, average: done.length ? revenue / done.length : 0,
    noShows: inRange.filter(b => b.status === 'noshow').length, cancelled: inRange.filter(b => b.status === 'cancelled').length,
    byDay: Array.from({ length: span }, (_, i) => {
      const date = addDays(from, i), list = done.filter(b => b.date === date)
      return { date, revenue: sum(list, 'amount'), visits: list.length }
    }),
    byBarber,
    byService: [...services.values()].map(s => ({ ...s, revenue: Math.round(s.revenue) })).sort((a, b) => b.revenue - a.revenue),
    heat, previousRevenue: sum(all.filter(b => b.date >= before && b.date < from && b.status === 'done' && b.payment), 'amount'),
    byVia: Object.fromEntries([...vias, 'other' as const].map(v => [v, owner ? inRange.filter(b => b.source === 'online' && b.status !== 'cancelled' && (b.via ?? 'other') === v).length : 0])) as Report['byVia'],
    byMethod, products, productCost, deposits, giftSold: total(cards) - total(back), giftUsed: done.reduce((n, b) => n + (b.payment!.gift?.amount ?? 0), 0), expenses,
    kept: owner ? Math.round(revenue + deposits + products - productCost - byBarber.reduce((n, b) => n + b.commission, 0) - expenses) : 0,
  }
}
