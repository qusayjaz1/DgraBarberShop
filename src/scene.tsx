import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { readRoute, usePage } from './lib/router.ts'
import { useI18n } from './lib/i18n.tsx'
import { HEAD } from './logo.tsx'
import { ARRIVE, cape, LONG, PULL } from './cape.ts'
import big from './sky/cloud-1.webp'
import long from './sky/cloud-2.webp'
import small from './sky/cloud-3.webp'
import face from './sky/face.webp'
import scissors from './sky/scissors.webp'
import comb from './sky/comb.webp'
import cap from './sky/pole-cap.webp'

/** One band wound round a cylinder and seen from the front, over and over: 100 wide, 140 for a whole turn. Turning it looks exactly like moving it down, so a loop of one turn has no seam. */
const wound = (from: number, thick: number) => {
  const edge = (at: number, back = false) => Array.from({ length: 33 }, (_, k) => { const a = (back ? 32 - k : k) / 32 * Math.PI - Math.PI / 2; return `${(50 + 49 * Math.sin(a)).toFixed(2)} ${(at - a / Math.PI * 70).toFixed(2)}` }).join('L')
  return Array.from({ length: 20 }, (_, n) => n * 140 + from).map(y => `M${edge(y)}L${edge(y + thick, true)}Z`).join('')
}
const red = wound(0, 40), blue = wound(70, 40)
export const Pole = () => <div className="pole"><img src={cap} alt="" draggable={false} />
  <div className="pole-glass"><div className="pole-core"><div className="pole-turn"><i><svg viewBox="0 0 100 100" preserveAspectRatio="xMinYMin meet"><path className="band-red" d={red} /><path className="band-blue" d={blue} /></svg></i></div><em /></div><b /></div>
  <img src={cap} alt="" draggable={false} /></div>
/** Two clouds far off, three near. Each crosses the sky at its own height and speed, already on its way when the page opens. */
const drifting = [small, long, big, small, long]

/** Evening. The lit pole, the face from the logo in brass, scissors and a comb hang in the air, and clear clouds pass in front of them. It is what every sheet of glass blurs. */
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

/** Once per visit, for customers only: the page is under a barber's cape, and the cape is whipped off. A tap or a key skips it. */
const wanted = () => { const { page } = readRoute(__DEMO__ ? location.hash.slice(1) : location.pathname); return !page.startsWith('staff') && page !== 'admin' && !matchMedia('(prefers-reduced-motion: reduce)').matches && !kept(() => sessionStorage.getItem('opened')) }
export function Opening() {
  const { lang } = useI18n(), [on, setOn] = useState(wanted), canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const el = canvas.current
    if (!on || !el) return
    const root = document.documentElement, done = () => setOn(false)
    // Sharp on a phone, but never more dots than a slow graphics chip can fill.
    const sharp = Math.min(2, devicePixelRatio || 1, Math.sqrt(3.2e6 / (innerWidth * innerHeight))); el.width = Math.round(innerWidth * sharp); el.height = Math.round(innerHeight * sharp)
    const cloth = cape(el, new Path2D(HEAD), lang === 'en' ? 1 : -1)
    if (!cloth) return done()
    root.classList.add('opening', 'covered'); kept(() => { sessionStorage.setItem('opened', '1'); return null })
    let t = 0, last = 0, frame = 0, count = 0, spent = 0, cuts = 0
    const next = (now: number) => {
      // A slow moment while the app loads holds the picture instead of skipping part of it.
      const took = last ? (now - last) / 1000 : 0; t += Math.min(cuts ? .08 : .05, took); last = now
      // Too slow for this device: fewer dots, which nobody sees on moving cloth, and in the end no shadow.
      if (took) { count++; spent += took } if (count === 5) { if (spent > .17 && cuts < 3) { cuts++; el.width = Math.round(el.width * .62); el.height = Math.round(el.height * .62) } count = spent = 0 }
      cloth.draw(t, cuts < 2)
      if (el.parentElement) el.parentElement.style.background = 'none' // plain cloth colour until the first picture is there
      if (t > PULL) root.classList.remove('covered') // the sky wakes up just before it can be seen
      if (t >= ARRIVE) root.classList.remove('opening')
      if (t >= LONG) done(); else frame = requestAnimationFrame(next)
    }
    frame = requestAnimationFrame(next); addEventListener('keydown', done); addEventListener('resize', done)
    const late = setTimeout(done, 8000)
    return () => { cancelAnimationFrame(frame); clearTimeout(late); cloth.end(); root.classList.remove('opening', 'covered'); removeEventListener('keydown', done); removeEventListener('resize', done) }
  }, [on]) // the language it opens in decides the side; it is over before anyone could change it
  return on ? <div className="open-cape" aria-hidden="true" onPointerDown={() => setOn(false)}><canvas ref={canvas} /></div> : null
}
