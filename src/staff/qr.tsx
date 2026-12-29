import qrcode from 'qrcode-generator'
import { useMemo } from 'react'

export function Qr({ url }: { url: string }) {
  const { d, n } = useMemo(() => { const q = qrcode(0, 'M'); q.addData(url); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; return { d, n } }, [url])
  return <svg className="qr" viewBox={`-2 -2 ${n + 4} ${n + 4}`} role="img" aria-label={url} shapeRendering="crispEdges"><path d={`M-2 -2h${n + 4}v${n + 4}h-${n + 4}z`} fill="#fff" /><path d={d} fill="#1a1c2e" /></svg>
}
export const bookingUrl = (set: string) => set || (__DEMO__ ? 'https://your-shop.example' : location.origin)
