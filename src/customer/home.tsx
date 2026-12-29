import { ArrowRight, AtSign, MapPin, Phone, Star } from 'lucide-react'
import { useState } from 'react'
import { hhmm, weekday } from '../../shared/time.ts'
import { FadeHead, type Fade } from '../fade-head.tsx'
import { useShop } from '../lib/data.tsx'
import { useI18n } from '../lib/i18n.tsx'
import { go } from '../lib/router.ts'
import { Button, Face, Rolling, Segments } from '../ui.tsx'
import { useDayName } from './parts.tsx'

export const Stars = ({ n }: { n: number }) => { const { t } = useI18n(); return <span className="stars" role="img" aria-label={t('star', { n })}>{[1, 2, 3, 4, 5].map(i => <Star key={i} size={15} className={i <= n ? 'on' : ''} />)}</span> }

export function Home() {
  const i = useI18n(), { t } = i, { config: c } = useShop(), s = c.settings, dayName = useDayName(), [fade, setFade] = useState<Fade>('mid')
  const today = s.hours[weekday(c.today)], open = !today.closed && c.now >= today.open && c.now < today.close, order = Array.from({ length: 7 }, (_, k) => (weekday(c.today) + k) % 7)
  const sunday = (k: number) => i.date(`2026-02-${String(k + 1).padStart(2, '0')}`, { weekday: 'long' })
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <h1><span>{t('h1a')}</span><span>{t('h1b')}</span><span>{t('h1c')}</span></h1>
          <p className="live"><i className={open ? 'dot on' : 'dot'} />{!open ? t('heroClosed') : !c.queue.open ? t('heroOpen', { t: hhmm(today.close) }) : c.queue.minutes ? t('heroWait', { n: c.queue.minutes }) : t('heroNoWait')}</p>
          <div className="row"><Button onClick={() => go('book', { fade })}>{t('bookChair')}</Button>{c.queue.open && <Button kind="line" onClick={() => go('queue')}>{t('joinQueue')}</Button>}</div>
        </div>
        <div className="hero-head">
          <FadeHead fade={fade} intro label={t('headLabel', { f: t(fade) })} />
          <Segments label={t('howHigh')} value={fade} onChange={setFade} options={(['low', 'mid', 'high'] as const).map(value => ({ value, label: t(value) }))} />
        </div>
      </section>

      <section className="band board">
        <div className="wrap split">
          <div><h2>{t('services')}</h2><p className="muted">{t('servicesHint')}</p>{s.loyaltyEvery > 0 && <p className="card-line"><StampRow every={s.loyaltyEvery} stamps={s.loyaltyEvery} />{t('loyaltyLine', { n: s.loyaltyEvery })}</p>}</div>
          <ul className="price-list">{c.services.map(x => <li key={x.id}><button type="button" onClick={() => go('book', { serviceId: x.id })}><span className="price-name">{i.of(x)}</span><span className="muted num">{t('min', { n: x.duration })}</span><strong className="num">{i.money(x.price, s.currency)}</strong><ArrowRight size={18} className="flip" /></button></li>)}</ul>
        </div>
      </section>

      <section className="band line-now">
        <div className="wrap split">
          <div><h2>{t('lineTitle')}</h2><p>{c.queue.open ? t('lineHelp') : t('lineClosed')}</p><Button kind="light" onClick={() => go(c.queue.open ? 'queue' : 'book')}>{c.queue.open ? t('joinQueue') : t('bookChair')}</Button></div>
          {c.queue.open && <div className="big-figures"><p><strong><Rolling value={c.queue.waiting} /></strong>{t('lineWaiting')}</p><p><strong><Rolling value={c.queue.minutes} /></strong>{t('lineMinutes')}</p></div>}
        </div>
      </section>

      <section className="band"><div className="wrap">
        <h2>{t('team')}</h2>
        <ul className="team">{c.barbers.map(b => { const free = c.nextFree[b.id]; return (
          <li key={b.id}><Face name={i.of(b)} photo={b.photo} size={88} /><div><h3>{i.of(b)}</h3><p className="muted">{i.pick(b.specialty, b.specialtyAr)}</p>
            <p className="num">{free ? <>{t('nextFree')} <b>{dayName(free.date, { weekday: 'short', day: 'numeric', month: 'short' })} <bdi>{hhmm(free.start)}</bdi></b></> : t('noFree')}</p>
            <Button kind="line" small disabled={!free} onClick={() => go('book', { barberId: b.id })}>{t('bookWith', { n: i.of(b) })}</Button></div></li>
        ) })}</ul>
      </div></section>

      {c.photos.length > 0 && <section className="band"><div className="wrap"><h2>{t('work')}</h2><div className="photos">{c.photos.map(p => <img key={p.id} src={p.image} alt={i.of(c.barbers.find(b => b.id === p.barberId)) || t('work')} loading="lazy" />)}</div></div></section>}

      {c.reviews.length > 0 && <section className="band soft"><div className="wrap">
        <h2>{t('reviews')}</h2><p className="muted">{t('reviewsCount', { a: c.rating.average, n: c.rating.count })}</p>
        <ul className="reviews">{c.reviews.filter(r => r.text).slice(0, 6).map(r => <li key={r.id}><Stars n={r.rating} /><blockquote><bdi>{r.text}</bdi></blockquote><p className="muted"><bdi>{r.name}</bdi>{t('comma')}{t('with', { n: i.of(c.barbers.find(b => b.id === r.barberId)) })}</p></li>)}</ul>
      </div></section>}

      <section className="band visit" id="visit"><div className="wrap split">
        <div><h2>{t('visit')}</h2>{i.pick(s.about, s.aboutAr) && <p>{i.pick(s.about, s.aboutAr)}</p>}
          <ul className="contacts">
            {i.pick(s.address, s.addressAr) && <li><MapPin size={18} /><span>{i.pick(s.address, s.addressAr)}{s.mapsUrl && <a href={s.mapsUrl} target="_blank" rel="noreferrer">{t('directions')}</a>}</span></li>}
            {s.phone && <li><Phone size={18} /><a href={'tel:' + s.phone.replace(/[^\d+]/g, '')}><bdi dir="ltr">{s.phone}</bdi></a></li>}
            {s.instagram && <li><AtSign size={18} /><a href={'https://instagram.com/' + s.instagram} target="_blank" rel="noreferrer"><bdi dir="ltr">{s.instagram}</bdi></a></li>}
          </ul></div>
        <div><h3>{t('hours')}</h3><dl className="hours">{order.map((k, n) => { const h = s.hours[k]; return <div key={k} className={n === 0 ? 'now' : ''}><dt>{n === 0 ? sunday(k) + t('comma') + t('today') : sunday(k)}</dt><dd className="num">{h.closed ? t('closed') : <bdi dir="ltr">{hhmm(h.open)}–{hhmm(h.close)}</bdi>}</dd></div> })}</dl></div>
      </div></section>
    </>
  )
}

/** Loyalty as a fade: each visit fills one bar, thick to thin. */
export function StampRow({ every, stamps }: { every: number; stamps: number }) {
  return <span className="stamps" aria-hidden="true">{Array.from({ length: Math.min(every, 20) }, (_, k) => <i key={k} className={k < stamps ? 'on' : ''} style={{ blockSize: 34 - k * (24 / Math.max(1, every - 1)) }} />)}</span>
}
