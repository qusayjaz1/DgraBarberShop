import { useEffect, useState } from 'react'
import { readRoute, usePage } from './lib/router.ts'
import { useI18n } from './lib/i18n.tsx'
import { Mark, Wordmark } from './logo.tsx'
import big from './sky/cloud-1.webp'
import long from './sky/cloud-2.webp'
import small from './sky/cloud-3.webp'

const Pole = () => <div className="pole"><div className="pole-turn"><i /></div><b /></div>
/** Two clouds far off, three near. Each crosses the sky at its own height and speed, already on its way when the page opens. */
const drifting = [small, long, big, small, long]

/** A blue sky, the barber pole a little out of focus, and clear clouds passing in front of it. It is what every sheet of glass blurs. */
export function Scene() {
  const page = usePage(), desk = page.startsWith('staff') || page === 'admin'
  return <div className={desk ? 'scene at-desk' : 'scene'} aria-hidden="true"><Pole />{drifting.map((src, k) => <img key={k} className={`cloud cloud-${k + 1}`} src={src} alt="" draggable={false} />)}</div>
}

const kept = (get: () => string | null) => { try { return get() } catch { return null } }
/** Anything that moves by itself for longer than a few seconds needs a way to stop it. */
export function SkyButton() {
  const { t } = useI18n(), [still, setStill] = useState(() => kept(() => localStorage.getItem('still')) === '1')
  useEffect(() => { document.documentElement.classList.toggle('still', still); kept(() => { localStorage.setItem('still', still ? '1' : ''); return null }) }, [still])
  return <button type="button" className="sky-btn" onClick={() => setStill(!still)}>{t(still ? 'cloudsOn' : 'cloudsOff')}</button>
}

/** Once per visit, for customers only: out of the clouds, past the pole, through a cloud and into the shop. A tap or a key skips it. */
const wanted = () => { const { page } = readRoute(__DEMO__ ? location.hash.slice(1) : location.pathname); return !page.startsWith('staff') && page !== 'admin' && !matchMedia('(prefers-reduced-motion: reduce)').matches && !kept(() => sessionStorage.getItem('opened')) }
export function Opening() {
  const [on, setOn] = useState(wanted)
  useEffect(() => {
    if (!on) return
    const root = document.documentElement, done = () => setOn(false)
    root.classList.add('opening'); kept(() => { sessionStorage.setItem('opened', '1'); return null })
    addEventListener('keydown', done)
    const late = setTimeout(done, 4500)
    return () => { root.classList.remove('opening'); removeEventListener('keydown', done); clearTimeout(late) }
  }, [on])
  if (!on) return null
  return (
    <div className="open-sky" aria-hidden="true" onPointerDown={() => setOn(false)}>
      <div className="open-back"><Pole /><img className="open-far" src={long} alt="" /><div className="open-name"><Mark size={132} /><Wordmark name="Fadeline" size={64} /></div></div>
      {[big, long, small, big].map((src, k) => <img key={k} className={`open-cloud open-cloud-${k + 1}`} src={src} alt="" />)}
      <div className="open-white" onAnimationEnd={() => setOn(false)} />
    </div>
  )
}
