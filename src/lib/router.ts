import { useMemo, useSyncExternalStore } from 'react'
import type { Per, PlanId, Via } from '../../shared/types.ts'
import { isVia } from '../../shared/via.ts'

/** Pages that belong to no shop: the list of shops, weddings everywhere, bookings on this phone, signing up, and the admin. */
export type OpenPage = 'shops' | 'grooms' | 'visits' | 'plans' | 'join' | 'admin'
export type ShopPage = 'home' | 'book' | 'my' | 'queue' | 'with' | 'weddings' | 'staff' | 'staff-calendar' | 'staff-clients' | 'staff-money' | 'staff-counter' | 'staff-screen' | 'staff-messages' | 'staff-shop' | 'staff-me' | 'staff-weddings'
export type Page = OpenPage | ShopPage
const open: Page[] = ['shops', 'grooms', 'visits', 'plans', 'join', 'admin']
const inShop: Page[] = ['home', 'book', 'my', 'queue', 'with', 'weddings', 'staff', 'staff-calendar', 'staff-clients', 'staff-money', 'staff-counter', 'staff-screen', 'staff-messages', 'staff-shop', 'staff-me', 'staff-weddings']
export const isOpenPage = (p: Page): p is OpenPage => open.includes(p)

export interface Route { shop: string; page: Page; /** A barber, on their own page. */ id: string }
/** `/s/<shop>/...` is a shop among others. Without it, it is the first shop, which had these addresses before there were more. */
export function readRoute(path: string): Route {
  let parts = path.split('/').filter(Boolean), shop = ''
  if (parts[0] === 's' && parts[1]) { shop = parts[1]; parts = parts.slice(2) }
  const [a = 'home', b = ''] = parts, page = (a === 'staff' && b ? `staff-${b}` : a) as Page
  if (!shop && open.includes(page)) return { shop: '', page, id: '' }
  return { shop, page: inShop.includes(page) ? page : 'home', id: page === 'with' ? b : '' }
}
const path = () => __DEMO__ ? location.hash.slice(1) : location.pathname

const listeners = new Set<() => void>()
const notify = () => listeners.forEach(f => f())
addEventListener('popstate', notify); addEventListener('hashchange', notify)

let many = false
/** With several shops the first one also gets an address of its own, because `/` is the list. */
export const setMany = (v: boolean) => { many = v }
/** The first shop has two addresses and one name. */
export const shopKey = (shop = readRoute(path()).shop) => shop === 'main' ? '' : shop

export interface At { shop?: string; id?: string }
export function href(p: Page, at: At = {}) {
  const shop = at.shop ?? readRoute(path()).shop, base = isOpenPage(p) ? '' : shop && !(shop === 'main' && !many) ? `/s/${shop}` : many ? '/s/main' : ''
  return (__DEMO__ ? '#' : '') + ((base + (p === 'home' ? '' : '/' + p.replace('-', '/')) + (at.id ? '/' + at.id : '')) || '/')
}

/** What the next page should start with, such as a service already picked on the home page. */
export let handoff: { serviceId?: string; serviceIds?: string[]; barberId?: string; styleId?: string; fade?: 'low' | 'mid' | 'high' | ''; code?: string; phone?: string; date?: string; packageId?: string; plan?: PlanId; per?: Per; /** Everything is picked but the time. */ again?: boolean } = {}
export function go(p: Page, carry: typeof handoff = {}, at: At = {}, replace?: boolean) {
  handoff = carry
  const to = href(p, at)
  if (to !== (__DEMO__ ? '#' : '') + path()) { if (replace) history.replaceState(null, '', to); else history.pushState(null, '', to); notify() }
  scrollTo({ top: 0, behavior: 'instant' })
}
/** A word a notification added to the address, read once and taken off again. */
export function carried(name: string) {
  const v = __DEMO__ ? null : new URLSearchParams(location.search).get(name)
  if (v) history.replaceState(null, '', location.pathname)
  return v && /^[A-Z0-9]{4,10}$/.test(v) ? v : ''
}
/** The link somebody came through, such as the one on Google. It is taken off the address and remembered until the tab closes. */
export function noteVia() {
  const q = new URLSearchParams(__DEMO__ ? '' : location.search), v = q.get('from'), friend = q.get('friend')
  if (v === null && friend === null) return
  q.delete('from'); q.delete('friend'); const rest = q.toString()
  history.replaceState(null, '', location.pathname + (rest ? '?' + rest : ''))
  if (isVia(v)) keepVia(v)
  if (friend && /^[A-Z0-9]{8}$/.test(friend)) { keepVia('friend'); try { localStorage.setItem(friendKey(), friend + ' ' + Date.now()) } catch { /* private mode */ } }
}
/** The link of a friend, kept for a month: people look first and book days later. The shop's side decides whether it counts. */
export const friendHere = () => { try { const [code, at] = (localStorage.getItem(friendKey()) ?? '').split(' '); return code && Date.now() - Number(at) < 30 * 864e5 ? code : undefined } catch { return undefined } }
const friendKey = () => 'friend:' + shopKey()
const viaKey = () => 'via:' + shopKey()
export const keepVia = (v: Via) => { try { sessionStorage.setItem(viaKey(), v) } catch { /* private mode */ } }
export const viaHere = () => { try { return sessionStorage.getItem(viaKey()) ?? undefined } catch { return undefined } }
const useHere = () => useSyncExternalStore(f => { listeners.add(f); return () => listeners.delete(f) }, path)
export const useRoute = () => { const p = useHere(); return useMemo(() => readRoute(p), [p]) }
export const usePage = () => useRoute().page
