import type { Via } from '../../shared/types.ts'
import { href, type At, type Page } from './router.ts'

/** A full address someone else can open. The demo has none, so it shows what one looks like. */
export const fullUrl = (page: Page, at?: At) => (__DEMO__ ? 'https://your-shop.example' : location.origin) + href(page, at).replace(/^#/, '').replace(/^\/$/, '')
export const bookingUrl = (set: string) => set || fullUrl('home')
const plus = (set: string, key: string, value: string) => { const u = new URL(bookingUrl(set)); u.searchParams.set(key, value); return u.href }
/** The same page, and the shop sees how many bookings came through this link. */
export const urlFrom = (set: string, via: Via) => plus(set, 'from', via)
/** A client's own link, for somebody they send. */
export const friendUrl = (set: string, code: string) => plus(set, 'friend', code)
