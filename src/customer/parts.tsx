import { motion } from 'motion/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import type { BookedItem, Cut, DayInfo, PublicBarber, Service, Slot } from '../../shared/types.ts'
import { priceRange } from '../../shared/prices.ts'
import { quietOff } from '../../shared/quiet.ts'
import { addDays, LATEST, realDay } from '../../shared/time.ts'
import { api } from '../lib/api.ts'
import { useShop } from '../lib/data.tsx'
import { useI18n } from '../lib/i18n.tsx'
import { Bell } from '../bell.tsx'
import { tileOf } from '../heads.ts'
import { Mark } from '../logo.tsx'
import { Pole } from '../scene.tsx'
import { Button, CutPic, ease, Field, useRun } from '../ui.tsx'
import { Price } from './quiet.tsx'

export const useDayName = () => {
  const { t, date } = useI18n(), { config } = useShop()
  // Past midnight the shop may still be on yesterday's day. "Today" is then the next one, as on the phone in your hand.
  const night = config.now >= 1440, today = night ? addDays(config.today, 1) : config.today
  return (d: string, opts?: Intl.DateTimeFormatOptions, start = 0) => { const day = realDay(d, start).date; return day === today ? t('today') : day === addDays(today, 1) ? t('tomorrow') : night && day === config.today ? t('tonight') : date(day, opts) }
}

/** What a service costs and takes across a team: one price, or the lowest with "from". */
export const useRange = () => {
  const i = useI18n(), { config: c } = useShop()
  return (s: Service, team: PublicBarber[] = c.barbers) => { const r = priceRange(s, team), n = i.money(r.price, c.settings.currency); return { price: r.most > r.price ? i.t('fromPrice', { n }) : n, time: r.longest > r.duration ? i.t('minRange', { a: r.duration, b: r.longest }) : i.t('min', { n: r.duration }) } }
}

/** Right after booking: the pole lies down, turns once, and the ticket comes out from under it, the code first. It plays one time and then stands still. */
export const Roller = ({ children }: { children: ReactNode }) => <div className="roller"><div className="roller-pole" aria-hidden="true"><Pole /></div>{children}</div>

/** The tile you pointed at, taken off the wall. It fills in while you choose and carries the code once you are booked. */
export function TicketCard({ items, cut, people = [], barber, date, start, end, price, from, code, name, footer }: {
  items: Pick<BookedItem, 'name' | 'nameAr' | 'nameHe' | 'price' | 'full' | 'id'>[]; cut?: Pick<Cut, 'art' | 'photo' | 'fade' | 'name' | 'nameAr' | 'nameHe' | 'id'> | null; people?: string[]; barber?: string; date?: string; start?: number; end?: number; price: number; /** Someone else may ask more, and nobody is picked yet. */ from?: boolean; code?: string; name?: string; footer?: ReactNode
}) {
  const i = useI18n(), { config } = useShop(), money = (n: number) => i.money(n, config.settings.currency), no = cut ? config.styles.findIndex(x => x.id === cut.id) + 1 : 0
  return (
    <article className={`ticket${code ? ' lit' : ''}`}>
      <div className={cut ? 'ticket-pic' : 'ticket-pic bare'} style={cut ? { background: tileOf(cut.art) } : undefined}>{cut ? <motion.div key={cut.id} className="ticket-head" initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: .3, ease }}><CutPic cut={cut} fade={cut.fade} /></motion.div> : <Mark size={56} />}{no > 0 && <b className="tile-no num">{no}</b>}</div>
      <div className="ticket-body">
        {!items.length ? <p className="muted">{i.t('emptyTicket')}</p> : <>
          {cut && <h3>{i.of(cut)}{cut.fade && <small className="muted">{i.t('comma')}{i.t(cut.fade)}</small>}</h3>}
          <ul>{items.map((x, k) => <li key={x.id + k}><span>{i.of(x)}</span><Price price={x.price} full={x.full} money={money} /></li>)}</ul>
          <dl>
            {date && <div><dt>{i.t('date')}</dt><dd>{i.day(date, start ?? 0)}</dd></div>}
            {start !== undefined && <div><dt>{i.t('time')}</dt><dd className="num"><bdi dir="ltr">{i.time(start)}{end ? `–${i.time(end)}` : ''}</bdi></dd></div>}
            {barber && <div><dt>{i.t('barber')}</dt><dd>{barber}</dd></div>}
            {name && <div><dt>{i.t('name')}</dt><dd><bdi>{name}</bdi></dd></div>}
            {people.length > 0 && <div><dt>{i.t('people')}</dt><dd>{people.map((p, k) => <span key={k}>{k > 0 && i.t('comma')}<bdi>{p}</bdi></span>)}</dd></div>}
          </dl>
          <div className="ticket-total"><span>{i.t('total')}</span><strong className="num">{from ? i.t('fromPrice', { n: money(price) }) : money(price)}</strong></div>
          {code && <div className="ticket-code"><span>{i.t('code')}</span><strong dir="ltr">{code}</strong></div>}
        </>}
        {footer}
      </div>
    </article>
  )
}

/** `who` is everyone free at that time, for a customer who takes anyone. */
export interface Picked { date: string; start: number | null; who?: string[] }
export function TimePicker({ serviceIds, each, barberId, length, value, onPick }: { serviceIds: string[]; /** One service for each person. */ each?: string[]; barberId: string; length?: number; value: Picked; onPick: (v: Picked) => void }) {
  const { t, date: fmt, time, rtl, lang } = useI18n(), dayName = useDayName(), { config } = useShop(), less = (start: number) => quietOff(config.settings, value.date, start)
  const [days, setDays] = useState<DayInfo[] | null>(null), [slots, setSlots] = useState<Slot[] | null>(null), [failed, setFailed] = useState(false), [n, setN] = useState(0)
  const strip = useRef<HTMLDivElement>(null), query = `services=${serviceIds.join(',')}&barber=${barberId}${length ? `&length=${length}` : ''}${each ? `&each=${each.join(',')}` : ''}`

  useEffect(() => {
    let live = true
    setFailed(false)
    api<DayInfo[]>('GET', 'days?' + query).then(d => {
      if (!live) return
      setDays(d)
      if (!d.some(x => x.date === value.date && x.state !== 'closed')) { const first = d.find(x => x.state === 'open' || x.state === 'few'); if (first) onPick({ date: first.date, start: null }) }
    }).catch(() => live && setFailed(true))
    return () => { live = false }
  }, [query, n])
  useEffect(() => {
    if (!value.date) return
    let live = true
    setSlots(null)
    api<Slot[]>('GET', `slots?${query}&date=${value.date}`).then(s => { if (live) { setSlots(s); const now = s.find(x => x.start === value.start); if (value.start !== null && (!now || String(now.barberIds) !== String(value.who))) onPick({ ...value, start: now ? now.start : null, who: now?.barberIds }) } }).catch(() => live && setFailed(true))
    return () => { live = false }
  }, [query, value.date, n])

  const slide = (dir: number) => strip.current?.scrollBy({ left: dir * (rtl ? -1 : 1) * strip.current.clientWidth * .8, behavior: 'smooth' })
  const state = days?.find(d => d.date === value.date)?.state
  const groups = [['morning', 0, 720], ['afternoon', 720, 1020], ['evening', 1020, 1440], ['afterMidnight', 1440, LATEST]] as const
  if (failed) return <p className="empty">{t('e_network')} <Button kind="line" small onClick={() => setN(x => x + 1)}>{t('next')}</Button></p>
  return (
    <div className="times">
      <div className="strip-wrap">
        <button type="button" className="icon-btn desk" aria-label={t('back')} onClick={() => slide(-1)}><ArrowLeft className="flip" size={18} /></button>
        <div className="strip" ref={strip}>
          {(days ?? Array.from({ length: 9 }, () => null)).map((d, k) => d ? (
            <button key={d.date} type="button" className={`day day-${d.state}`} aria-pressed={d.date === value.date} disabled={d.state === 'closed'} onClick={() => onPick({ date: d.date, start: null })}>
              <small>{k < 3 ? dayName(d.date, { weekday: 'short' }) : fmt(d.date, { weekday: 'short' })}</small><b className="num">{Number(d.date.slice(8))}</b><small>{d.state === 'closed' ? t('closed') : d.state === 'queue' ? t('walkShort') : d.state === 'full' ? t('full') : d.state === 'few' ? t('few') : fmt(d.date, { month: 'short' })}</small>
            </button>
          ) : <span key={k} className="day ghost" />)}
        </div>
        <button type="button" className="icon-btn desk" aria-label={t('next')} onClick={() => slide(1)}><ArrowRight className="flip" size={18} /></button>
      </div>
      {state === 'closed' ? <p className="empty">{t('dayClosed')}</p> : state === 'queue' ? <p className="empty">{t('walkDay')}</p> : state === 'full' ? <Waitlist key={value.date + lang} date={value.date} serviceIds={serviceIds} each={each} length={length} barberId={barberId} />
        : !slots ? <div className="slots" aria-busy="true">{Array.from({ length: 12 }, (_, k) => <span key={k} className="slot ghost" />)}</div>
        : groups.map(([label, from, to]) => { const list = slots.filter(s => s.start >= from && s.start < to); return list.length > 0 && (
          <section key={label}><h3>{t(label, { d: fmt(addDays(value.date, 1)) })}</h3><div className="slots">{list.map(s => <button key={s.start} type="button" className="slot num" aria-pressed={s.start === value.start} onClick={() => onPick({ ...value, start: s.start, who: s.barberIds })}>{time(s.start)}{less(s.start) > 0 && <small>{t('percentOff', { n: less(s.start) })}</small>}</button>)}</div></section>
        ) })}
    </div>
  )
}

function Waitlist({ date, serviceIds, each, length, barberId }: { date: string; serviceIds: string[]; each?: string[]; length?: number; barberId: string }) {
  const { t, lang, date: fmt } = useI18n(), run = useRun(), [name, setName] = useState(''), [phone, setPhone] = useState(''), [done, setDone] = useState('')
  if (done) return <div className="stack"><p className="empty">{t('waitlistDone', { d: fmt(date) })}</p><Bell why="bellWait" wait={done} /></div>
  return (
    <form className="panel waitlist" onSubmit={e => { e.preventDefault(); void run(async () => { setDone((await api<{ id: string }>('POST', 'waitlist', { name, phone, serviceIds, each, length, barberId, date, lang })).id) }) }}>
      <h3>{t('dayFull')}</h3><p className="muted">{t('waitlistHint')}</p>
      <div className="grid2"><Field label={t('name')} value={name} onChange={e => setName(e.target.value)} autoComplete="name" /><Field label={t('phone')} value={phone} onChange={e => setPhone(e.target.value)} type="tel" autoComplete="tel" dir="ltr" /></div>
      <Button type="submit" busy={run.busy}>{t('waitlistAsk')}</Button>
    </form>
  )
}
