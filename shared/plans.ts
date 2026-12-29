import type { PlanId, PlanPrice, Plans, ShopKind, ShopPlan, Standing } from './types.ts'

/** What the admin starts from. Nobody else sees these numbers until they are saved. */
export const suggested: Plans = { set: false, currency: '₪', trialDays: 30, how: '', list: [{ id: 'solo', barbers: 1, month: 79, year: 790 }, { id: 'shop', barbers: 5, month: 149, year: 1490 }, { id: 'house', barbers: 0, month: 249, year: 2490 }] }
export const isPlan = (v: unknown): v is PlanId => suggested.list.some(p => p.id === v)
export const planFor = (kind: ShopKind): PlanId => kind === 'shop' ? 'shop' : 'solo'
export const priceOf = (plans: Plans, id: PlanId): PlanPrice => plans.list.find(p => p.id === id) ?? suggested.list.find(p => p.id === id)!
/** How many barbers fit. Nought in the list means any number. */
export const roomIn = (plans: Plans, id: PlanId) => priceOf(plans, id).barbers || Infinity

/** The same day some months on, or the last day a shorter month has. */
export function addMonths(date: string, n: number) {
  const [y, m, d] = date.split('-').map(Number), last = new Date(Date.UTC(y, m + n, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10)
}
/** What paying by the year keeps in the pocket. */
export const saving = (p: { month: number; year: number }) => Math.max(0, p.month * 12 - p.year)
export const standing = (plan: ShopPlan, today: string): Standing => !plan.until ? 'waiting' : plan.until < today ? 'due' : plan.payments.length ? 'paid' : 'trial'
/** A payment starts where the last days end, or today when they are long gone. */
export function paid(plan: ShopPlan, amount: number, today: string, at: string): ShopPlan {
  const start = plan.until > today ? plan.until : today
  return { ...plan, until: addMonths(start, plan.per === 'year' ? 12 : 1), payments: [{ at, amount, per: plan.per, from: plan.until || today }, ...plan.payments].slice(0, 60) }
}
