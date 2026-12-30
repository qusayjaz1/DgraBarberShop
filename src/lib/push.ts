import { api } from './api.ts'
import { shopKey } from './router.ts'

/** What shows the shop that this phone may hear about something. */
export interface Proof { tickets?: { code: string; phone: string }[]; weddings?: { code: string; phone: string }[]; queue?: string; wait?: string }
export type As = 'customer' | 'staff'

/** The demo is one page without a server of its own, so it has nowhere to be told from. */
export const canPush = () => !__DEMO__ && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
/** An iPhone or iPad takes notifications only from an app on its Home Screen. */
export const wantsHome = () => !__DEMO__ && !canPush() && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1))
export const blocked = () => canPush() && Notification.permission === 'denied'

const flag = (as: As) => `push:${as}:${shopKey()}`
/** The address this phone gave the shop, or nothing when it is off. */
export const pushOn = (as: As) => { try { return localStorage.getItem(flag(as)) ?? '' } catch { return '' } }
const keep = (as: As, v: string) => { try { v ? localStorage.setItem(flag(as), v) : localStorage.removeItem(flag(as)) } catch { /* private mode */ } }

const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
async function subscription() {
  await navigator.serviceWorker.register('/sw.js')
  const [reg, { key }] = await Promise.all([navigator.serviceWorker.ready, api<{ key: string }>('GET', 'push/key')]), wanted = bytes(key)
  let sub = await reg.pushManager.getSubscription()
  const has = sub?.options.applicationServerKey && new Uint8Array(sub.options.applicationServerKey)
  if (sub && has && !(has.length === wanted.length && has.every((b, i) => b === wanted[i]))) { await sub.unsubscribe(); sub = null }
  return (sub ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: wanted })).toJSON()
}
/** Asks the phone, then tells the shop. Must start from a tap. False when the person said no. */
export async function turnOn(as: As, proof: Proof, lang: string) {
  if (await Notification.requestPermission() !== 'granted') return false
  await tell(as, proof, lang, true)
  return true
}
/** Keeps the shop up to date: a new booking on this phone, another language, or a new address from the phone. */
export async function tell(as: As, proof: Proof, lang: string, hello = false) {
  const sub = await subscription().catch(() => { throw new Error('push') })
  const { sent } = await api<{ sent: boolean }>('POST', as === 'staff' ? 'staff/push' : 'push', { ...proof, sub, lang, hello })
  keep(as, sub.endpoint ?? '')
  // The first one goes out at once. If it does not get through, saying "on" would be a promise the shop cannot keep.
  if (hello && !sent) { await turnOff(as).catch(() => {}); throw new Error('push') }
}
/** Before a sign-out this must run while the token is still there. */
export async function turnOff(as: As) {
  const endpoint = pushOn(as)
  keep(as, '')
  if (endpoint) await api('POST', as === 'staff' ? 'staff/push/off' : 'push/off', { endpoint })
}
