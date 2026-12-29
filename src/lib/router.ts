import { useSyncExternalStore } from 'react'

export type Page = 'home' | 'book' | 'my' | 'queue' | 'staff' | 'staff-calendar' | 'staff-clients' | 'staff-money' | 'staff-counter' | 'staff-screen' | 'staff-messages' | 'staff-shop'
const pages: Page[] = ['home', 'book', 'my', 'queue', 'staff', 'staff-calendar', 'staff-clients', 'staff-money', 'staff-counter', 'staff-screen', 'staff-messages', 'staff-shop']

const read = (): Page => {
  const raw = __DEMO__ ? location.hash.slice(1) : location.pathname.slice(1).replace(/\/+$/, '').replace('/', '-')
  return pages.includes(raw as Page) ? raw as Page : 'home'
}
const listeners = new Set<() => void>()
const notify = () => listeners.forEach(f => f())
addEventListener('popstate', notify); addEventListener('hashchange', notify)

export const href = (p: Page) => __DEMO__ ? '#' + p : p === 'home' ? '/' : '/' + p.replace('-', '/')

/** What the next page should start with, such as a service already picked on the home page. */
export let handoff: { serviceId?: string; serviceIds?: string[]; barberId?: string; styleId?: string; fade?: 'low' | 'mid' | 'high' | ''; code?: string; phone?: string } = {}
export function go(p: Page, carry: typeof handoff = {}) {
  handoff = carry
  if (p !== read()) { if (__DEMO__) location.hash = p; else history.pushState(null, '', href(p)); notify() }
  scrollTo({ top: 0, behavior: 'instant' })
}
export const usePage = () => useSyncExternalStore(f => { listeners.add(f); return () => listeners.delete(f) }, read)
