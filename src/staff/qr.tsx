import qrcode from 'qrcode-generator'
import { useMemo } from 'react'
import type { Via } from '../../shared/types.ts'
import { href, type At, type Page } from '../lib/router.ts'

export function Qr({ url }: { url: string }) {
  const { d, n } = useMemo(() => { const q = qrcode(0, 'M'); q.addData(url); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; return { d, n } }, [url])
  return <svg className="qr" viewBox={`-2 -2 ${n + 4} ${n + 4}`} role="img" aria-label={url} shapeRendering="crispEdges"><path d={`M-2 -2h${n + 4}v${n + 4}h-${n + 4}z`} fill="#fff" /><path d={d} fill="#1a1c2e" /></svg>
}
/** A full address someone else can open. The demo has none, so it shows what one looks like. */
export const fullUrl = (page: Page, at?: At) => (__DEMO__ ? 'https://your-shop.example' : location.origin) + href(page, at).replace(/^#/, '').replace(/^\/$/, '')
/** The same page, and the shop sees how many bookings came through this link. */
export const urlFrom = (set: string, via: Via) => { const u = new URL(bookingUrl(set)); u.searchParams.set('from', via); return u.href }
export const bookingUrl = (set: string) => set || fullUrl('home')
