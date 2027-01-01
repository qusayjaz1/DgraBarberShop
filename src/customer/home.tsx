import { motion } from 'motion/react'
import { useState } from 'react'
import { ArrowRight, AtSign, MapPin, Phone, Star } from 'lucide-react'
import { comingUp } from '../../shared/special.ts'
import { addDays, hhmm, weekday } from '../../shared/time.ts'
import { useShop } from '../lib/data.tsx'
import { useI18n } from '../lib/i18n.tsx'
import { go } from '../lib/router.ts'
import { Button, CutPic, Link, ProductPic, Rolling } from '../ui.tsx'
import { tileOf } from '../heads.ts'
import { useDayName, useRange } from './parts.tsx'
import { QuietList } from './quiet.tsx'

export const Stars = ({ n }: { n: number }) => { const { t } = useI18n(); return <span className="stars" role="img" aria-label={t('star', { n })}>{[1, 2, 3, 4, 5].map(i => <Star key={i} size={15} className={i <= n ? 'on' : ''} />)}</span> }

export function Home() {
  const i = useI18n(), { t } = i, { config: c } = useShop(), s = c.settings, dayName = useDayName(), range = useRange(), special = comingUp(s.dates, c.today), packs = c.services.filter(x => x.pack), short = (d: string) => dayName(d, { weekday: 'short', day: 'numeric', month: 'short' })
  const dayOn = (d: string) => s.dates.find(x => x.date === d) ?? s.hours[weekday(d)], today = dayOn(c.today), open = !today.closed && c.now >= today.open && c.now < today.close, order = Array.from({ length: 7 }, (_, k) => addDays(c.today, k))
  const dayOf = (d: string) => i.date(d, { weekday: 'long' })
  const next = Object.values(c.nextFree).filter(x => x !== null).sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start)[0]
  const when = !next ? t('noFree') : next.date === c.today ? t('nextChair', { t: hhmm(next.start) }) : t('nextChairDay', { d: dayName(next.date, undefined, next.start), t: hhmm(next.start) })
  return (
    <>
      <section className={open ? 'poster' : 'poster shut'}>
        <div className="poster-say">
          <h1>{t('heroTitle')}</h1>
          <p>{open ? <>{t('openUntil', { t: hhmm(today.close) })}<br /></> : !today.closed && <>{c.now < today.open ? t('opensAt', { t: hhmm(today.open) }) : t('closedNow')}<br /></>}{when}{c.queue.open && <><br />{t('nWaiting', { n: c.queue.waiting })}</>}{!open && c.queue.open === false && today.closed && <><br />{t('heroClosed')}</>}</p>
          <div className="row"><Button onClick={() => go('book')}>{t('bookAny')}</Button>{c.queue.open && <Button kind="light" onClick={() => go('queue')}>{t('joinQueue')}</Button>}</div>
        </div>
        {c.styles.length > 0 && <Stage />}
      </section>

      {special.length > 0 && <section className="band special"><div className="wrap split"><h2>{t('specialDays')}</h2>
        <ul>{special.map(d => <li key={d.from}><b>{short(d.from)}{d.to !== d.from && ` – ${short(d.to)}`}</b><span className="num">{d.closed ? t('closed') : <bdi dir="ltr">{hhmm(d.open)}–{hhmm(d.close)}</bdi>}</span>{d.iftar && <><span className="muted">{t('iftarPublic')}</span><span className="status">{t('ramadan')}</span></>}{d.only && <span className="status">{t(d.only === 'queue' ? 'walkOnly' : 'bookOnly')}</span>}</li>)}</ul></div></section>}

      <section className="band prices"><div className="wrap split">
        <div><h2>{t('services')}</h2>{s.loyaltyEvery > 0 && <div className="card-line"><StampRow every={s.loyaltyEvery} stamps={s.loyaltyEvery} /><p>{t('loyaltyLine', { n: s.loyaltyEvery })}</p></div>}
          {packs.length > 0 && <div className="packs"><h3>{t('prepaid')}</h3><ul>{packs.map(x => <li key={x.id}><span>{i.of(x)}</span><b className="num">{t('packLine', { n: x.pack!.visits, p: i.money(x.pack!.price, s.currency) })}</b></li>)}</ul><p className="muted">{t('packWhere')}</p></div>}
          {!!s.quiet?.length && <QuietList list={s.quiet} />}</div>
        <ul className="price-list">{c.services.map(x => <li key={x.id}><button type="button" onClick={() => go('book', { serviceId: x.id })}><span className="price-name">{i.of(x)}</span><span className="muted num">{range(x).time}</span><strong className="num">{range(x).price}</strong><ArrowRight size={18} className="flip" /></button></li>)}</ul>
      </div></section>

      {c.queue.open && <section className="line-now"><div className="wrap split">
        <div><h2>{t('queueLead')}</h2><p>{t('lineHelp')}</p><Button onClick={() => go('queue')}>{t('joinQueue')}</Button></div>
        <div className="big-figures"><p><strong><Rolling value={c.queue.waiting} /></strong>{t('lineWaiting')}</p><p><strong><Rolling value={c.queue.minutes} /></strong>{t('lineMinutes')}</p></div>
      </div></section>}

      <section className="band"><div className="wrap">
        <h2>{t('team')}</h2>
        <ul className="team" style={{ '--n': Math.min(4, Math.max(3, c.barbers.length)) } as React.CSSProperties}>{c.barbers.map((b, k) => { const free = c.nextFree[b.id]; return (
          <li key={b.id}><div className={`team-pic tint-${['wine', 'teal', 'brass', 'green'][k % 4]}`}>{b.photo ? <img src={b.photo} alt="" loading="lazy" /> : <span aria-hidden="true">{[...i.of(b)][0]}</span>}</div>
            <h3><Link to="with" at={{ id: b.id }}>{i.of(b)}</Link></h3><p className="muted">{i.text(b, 'specialty')}</p>{c.ratings[b.id]?.count > 0 && <p className="team-stars num"><Star size={15} aria-hidden="true" />{t('reviewsCount', { a: c.ratings[b.id].average, n: c.ratings[b.id].count })}</p>}
            <p className="num">{free ? <>{t('nextFree')} <b>{dayName(free.date, { weekday: 'short', day: 'numeric', month: 'short' }, free.start)} <bdi>{hhmm(free.start)}</bdi></b></> : t('noFree')}</p>
            <Button kind="line" disabled={!free} onClick={() => go('book', { barberId: b.id })}>{t('bookWith', { n: i.of(b) })}</Button></li>
        ) })}</ul>
      </div></section>

      {c.packages.length > 0 && <section className="band wed"><div className="wrap split">
        <div><h2>{t('groomTitle')}</h2><p>{t('groomLead')}</p><Button onClick={() => go('weddings')}>{t('askPrice')}</Button></div>
        <ul className="price-list">{c.packages.map(p => <li key={p.id}><button type="button" onClick={() => go('weddings', { packageId: p.id })}><span className="price-name">{i.of(p)}</span><span className="muted num">{t('forPeople', { n: p.people })}</span><strong className="num">{i.money(p.price, s.currency)}</strong><ArrowRight size={18} className="flip" /></button></li>)}</ul>
      </div></section>}

      {c.products.length > 0 && <section className="band goods-band"><div className="wrap">
        <h2>{t('shelf')}</h2><p className="muted">{t('shelfHint')}</p>
        <ul className="shelf">{c.products.map((p, k) => <li key={p.id} className={p.inStock ? '' : 'out'}><div className="shelf-pic"><ProductPic photo={p.photo} n={k} /></div><h3>{i.of(p)}</h3><p className="num">{p.inStock ? i.money(p.price, s.currency) : t('soldOut')}</p></li>)}</ul>
      </div></section>}

      {c.photos.length > 0 && <section className="band"><div className="wrap"><h2>{t('work')}</h2><div className="photos">{c.photos.map(p => <img key={p.id} src={p.image} alt={i.of(c.barbers.find(b => b.id === p.barberId)) || t('work')} loading="lazy" />)}</div></div></section>}

      {c.reviews.some(r => r.text) && <section className="band"><div className="wrap split">
        <div><h2>{t('reviews')}</h2><p className="muted">{t('reviewsCount', { a: c.rating.average, n: c.rating.count })}</p></div>
        <ul className="reviews">{c.reviews.filter(r => r.text).slice(0, 4).map(r => <li key={r.id}><blockquote dir="auto">{r.text}</blockquote><p className="review-by"><Stars n={r.rating} /><span className="muted"><bdi>{r.name}</bdi>{t('comma')}{t('with', { n: i.of(c.barbers.find(b => b.id === r.barberId)) })}</span></p></li>)}</ul>
      </div></section>}

      <section className="band visit" id="visit"><div className="wrap split">
        <div><h2>{t('visit')}</h2>{i.text(s, 'about') && <p>{i.text(s, 'about')}</p>}
          <ul className="contacts">
            {i.text(s, 'address') && <li><MapPin size={20} /><span>{i.text(s, 'address')}{s.mapsUrl && <a href={s.mapsUrl} target="_blank" rel="noreferrer">{t('directions')}</a>}</span></li>}
            {s.phone && <li><Phone size={20} /><a href={'tel:' + s.phone.replace(/[^\d+]/g, '')}><bdi dir="ltr">{s.phone}</bdi></a></li>}
            {s.instagram && <li><AtSign size={20} /><a href={'https://instagram.com/' + s.instagram} target="_blank" rel="noreferrer"><bdi dir="ltr">{s.instagram}</bdi></a></li>}
          </ul></div>
        <div><h3>{t('hours')}</h3><dl className="hours">{order.map((k, n) => { const h = dayOn(k); return <div key={k} className={n === 0 ? 'now' : ''}><dt>{n === 0 ? dayOf(k) + t('comma') + t('today') : dayOf(k)}</dt><dd className="num">{h.closed ? t('closed') : <bdi dir="ltr">{hhmm(h.open)}–{hhmm(h.close)}</bdi>}</dd></div> })}</dl></div>
      </div></section>
    </>
  )
}

/** The poster in the barber's mirror: point at a number and that head takes the stage. */
function Stage() {
  const i = useI18n(), { t } = i, { config: c } = useShop(), wall = c.styles.slice(0, 12), [at, setAt] = useState(0), cut = wall[at] ?? wall[0], range = useRange(), service = c.services.find(v => v.id === cut.serviceId)
  return (
    <div className="panes">
      <div className="stage" style={{ background: tileOf(cut.art) }}>
        <motion.div key={cut.id} className="stage-pic" initial={{ y: 26, scale: .94 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 20 }}><CutPic cut={cut} big /></motion.div>
        <b className="stage-no num" aria-hidden="true">{at + 1}</b>
        <div className="stage-say"><p><strong>{i.of(cut)}</strong>{service && <span className="num">{range(service).price}{t('comma')}{range(service).time}</span>}</p><Button onClick={() => go('book', { styleId: cut.id })}>{t('bookThis')}</Button></div>
      </div>
      <div className="rail">{wall.map((x, k) => <button key={x.id} type="button" className="tile" aria-pressed={x === cut} aria-label={`${k + 1} ${i.of(x)}`} style={{ background: tileOf(x.art), '--k': k } as React.CSSProperties} onClick={() => setAt(k)}><b className="tile-no num">{k + 1}</b><CutPic cut={x} /></button>)}</div>
    </div>
  )
}

/** Loyalty as a fade: each visit fills one bar, thick to thin. */
export function StampRow({ every, stamps }: { every: number; stamps: number }) {
  return <span className="stamps" aria-hidden="true">{Array.from({ length: Math.min(every, 20) }, (_, k) => <i key={k} className={k < stamps ? 'on' : ''} style={{ blockSize: 36 - k * (26 / Math.max(1, every - 1)) }} />)}</span>
}
