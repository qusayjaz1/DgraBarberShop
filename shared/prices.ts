import type { Barber, GiftCard, Service } from './types.ts'

type Work = Pick<Service, 'id' | 'price' | 'duration'>

/** A service the way one barber does it. What they left empty is the shop's own. */
export function asDone<S extends Work>(s: S, b?: Pick<Barber, 'own'> | null): S {
  const o = b?.own?.[s.id]
  return o ? { ...s, price: o.price ?? s.price, duration: o.duration ?? s.duration } : s
}
export const does = (b: Pick<Barber, 'serviceIds'>, id: string) => !b.serviceIds || b.serviceIds.includes(id)

/** What a service costs and takes across a team, before anyone is chosen. */
export function priceRange(s: Work, team: Pick<Barber, 'own' | 'serviceIds'>[]) {
  const list = team.filter(b => does(b, s.id)).map(b => asDone(s, b)), all = list.length ? list : [s], prices = all.map(x => x.price), times = all.map(x => x.duration)
  return { price: Math.min(...prices), most: Math.max(...prices), duration: Math.min(...times), longest: Math.max(...times) }
}

/** What one visit off a prepaid card is worth. The last one takes what is left, so the card ends at nothing. */
export const visitWorth = (g: Pick<GiftCard, 'balance' | 'pass'>) => !g.pass?.left ? 0 : g.pass.left === 1 ? g.balance : Math.floor(g.balance / g.pass.left)
