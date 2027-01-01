import { ArrowRight } from 'lucide-react'
import type { PublicBarber } from '../../shared/types.ts'
import { asDone, does } from '../../shared/prices.ts'
import { dayFor } from '../../shared/slots.ts'
import { addDays, hhmm } from '../../shared/time.ts'
import { useShop } from '../lib/data.tsx'
import { useI18n } from '../lib/i18n.tsx'
import { go } from '../lib/router.ts'
import { Button } from '../ui.tsx'
import { Stars } from './home.tsx'
import { useDayName } from './parts.tsx'

/** One barber's own page: the link a barber hands to their clients. */
export function With({ b }: { b: PublicBarber }) {
  const i = useI18n(), { t } = i, { config: c } = useShop(), dayName = useDayName(), free = c.nextFree[b.id], stars = c.ratings[b.id], money = (n: number) => i.money(n, c.settings.currency), name = i.of(b)
  const services = c.services.filter(s => does(b, s.id)).map(s => asDone(s, b)), photos = c.photos.filter(p => p.barberId === b.id), reviews = c.reviews.filter(r => r.barberId === b.id && r.text).slice(0, 4), tint = ['wine', 'brass', 'green', 'teal'][c.barbers.indexOf(b) % 4]
  return (
    <>
      <section className="chair">
        <div className={`chair-pic tint-${tint}`}>{b.photo ? <img src={b.photo} alt="" /> : <span aria-hidden="true">{[...name][0]}</span>}</div>
        <div className="chair-say">
          <h1>{name}</h1>
          <p className="lead">{i.text(b, 'specialty')}</p>
          {stars?.count > 0 && <p className="row"><Stars n={Math.round(stars.average)} /><span className="muted">{t('reviewsCount', { a: stars.average, n: stars.count })}</span></p>}
          {i.text(b, 'bio') && <p className="chair-bio">{i.text(b, 'bio')}</p>}
          <p className="num">{b.paused ? t('pausedNow', { n: name }) : free ? <>{t('nextFree')} <b>{dayName(free.date, undefined, free.start)} <bdi>{hhmm(free.start)}</bdi></b></> : t('noFree')}</p>
          <div className="row"><Button disabled={!free || !c.live} onClick={() => go('book', { barberId: b.id })}>{t('bookWith', { n: name })}</Button>{b.weddings && c.packages.length > 0 && <Button kind="line" onClick={() => go('weddings', { barberId: b.id })}>{t('askWedding')}</Button>}</div>
        </div>
      </section>
      <section className="band"><div className="wrap split">
        <div><h2>{t('hours')}</h2><dl className="hours">{Array.from({ length: 7 }, (_, k) => addDays(c.today, k)).map((d, k) => { const h = dayFor(c, b, d); return <div key={d} className={k ? '' : 'now'}><dt>{k ? i.date(d, { weekday: 'long' }) : t('today')}</dt><dd className="num">{h ? <bdi dir="ltr">{hhmm(h.start)}–{hhmm(h.end)}</bdi> : t('dayOff')}</dd></div> })}</dl></div>
        <div><h2>{t('services')}</h2><ul className="price-list">{services.map(x => <li key={x.id}><button type="button" disabled={!free} onClick={() => go('book', { serviceId: x.id, barberId: b.id })}><span className="price-name">{i.of(x)}</span><span className="muted num">{t('min', { n: x.duration })}</span><strong className="num">{money(x.price)}</strong><ArrowRight size={18} className="flip" /></button></li>)}</ul></div>
      </div></section>
      {photos.length > 0 && <section className="band"><div className="wrap"><h2>{t('work')}</h2><div className="photos">{photos.map(p => <img key={p.id} src={p.image} alt={name} loading="lazy" />)}</div></div></section>}
      {reviews.length > 0 && <section className="band"><div className="wrap"><h2>{t('reviews')}</h2><ul className="reviews">{reviews.map(r => <li key={r.id}><blockquote dir="auto">{r.text}</blockquote><p className="review-by"><Stars n={r.rating} /><span className="muted"><bdi>{r.name}</bdi></span></p></li>)}</ul></div></section>}
    </>
  )
}
