import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { readRoute, usePage } from './lib/router.ts'
import { useI18n } from './lib/i18n.tsx'
import { HEAD } from './logo.tsx'
import { ARRIVE, draw, LONG } from './drill.ts'
import big from './sky/cloud-1.webp'
import long from './sky/cloud-2.webp'
import small from './sky/cloud-3.webp'
import face from './sky/face.webp'
import scissors from './sky/scissors.webp'
import comb from './sky/comb.webp'

const Pole = () => <div className="pole"><div className="pole-turn"><i /></div><b /></div>
/** Two clouds far off, three near. Each crosses the sky at its own height and speed, already on its way when the page opens. */
const drifting = [small, long, big, small, long]

/** A sunset. The pole, the face from the logo, scissors and a comb stand a little out of focus, and clear clouds pass in front of them. It is what every sheet of glass blurs. */
export function Scene() {
  const page = usePage(), desk = page.startsWith('staff') || page === 'admin'
  return <div className={desk ? 'scene at-desk' : 'scene'} aria-hidden="true">
    {[scissors, comb, face].map((src, k) => <img key={k} className={`thing thing-${k + 1}`} src={src} alt="" draggable={false} />)}<Pole />
    {drifting.map((src, k) => <img key={k} className={`cloud cloud-${k + 1}`} src={src} alt="" draggable={false} />)}
  </div>
}

const kept = (get: () => string | null) => { try { return get() } catch { return null } }
/** Anything that moves by itself for longer than a few seconds needs a way to stop it. */
export function SkyButton() {
  const { t } = useI18n(), [still, setStill] = useState(() => kept(() => localStorage.getItem('still')) === '1')
  useEffect(() => { document.documentElement.classList.toggle('still', still); kept(() => { localStorage.setItem('still', still ? '1' : ''); return null }) }, [still])
  return <button type="button" className="sky-btn" onClick={() => setStill(!still)}>{t(still ? 'cloudsOn' : 'cloudsOff')}</button>
}

/** Once per visit, for customers only: the pole drills its colours over the page, and the page opens out of the middle. A tap or a key skips it. */
const wanted = () => { const { page } = readRoute(__DEMO__ ? location.hash.slice(1) : location.pathname); return !page.startsWith('staff') && page !== 'admin' && !matchMedia('(prefers-reduced-motion: reduce)').matches && !kept(() => sessionStorage.getItem('opened')) }
export function Opening() {
  const [on, setOn] = useState(wanted), canvas = useRef<HTMLCanvasElement>(null), back = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = canvas.current, c = el?.getContext('2d')
    if (!on || !el || !c) return
    const root = document.documentElement, done = () => setOn(false), head = new Path2D(HEAD)
    root.classList.add('opening', 'drilling'); kept(() => { sessionStorage.setItem('opened', '1'); return null })
    let t = 0, last = 0, frame = 0
    const next = (now: number) => {
      // A slow moment while the app loads holds the picture instead of skipping part of it.
      t += last ? Math.min(.05, (now - last) / 1000) : 0; last = now
      const sharp = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight
      if (el.width !== Math.round(W * sharp) || el.height !== Math.round(H * sharp)) { el.width = Math.round(W * sharp); el.height = Math.round(H * sharp) }
      c.setTransform(sharp, 0, 0, sharp, 0, 0); draw(c, W, H, t, head)
      if (t > 2.4 && back.current) back.current.hidden = true
      if (t > 2.7) root.classList.remove('drilling') // the sky wakes up just before the middle opens onto it
      if (t >= ARRIVE) root.classList.remove('opening')
      if (t >= LONG) done(); else frame = requestAnimationFrame(next)
    }
    frame = requestAnimationFrame(next); addEventListener('keydown', done)
    const late = setTimeout(done, 9000)
    return () => { cancelAnimationFrame(frame); clearTimeout(late); root.classList.remove('opening', 'drilling'); removeEventListener('keydown', done) }
  }, [on])
  if (!on) return null
  return <div className="open-sky" aria-hidden="true" onPointerDown={() => setOn(false)}><div className="open-back" ref={back}><img src={big} alt="" /><img src={long} alt="" /></div><canvas ref={canvas} /></div>
}
