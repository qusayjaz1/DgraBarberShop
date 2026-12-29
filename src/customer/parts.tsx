import { motion } from 'motion/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import type { BookedItem, DayInfo, Slot } from '../../shared/types.ts'
import { addDays } from '../../shared/time.ts'
import { api } from '../lib/api.ts'
import { useShop } from '../lib/data.tsx'
import { useI18n } from '../lib/i18n.tsx'
import { Button, Field, Mark, useRun } from '../ui.tsx'

export const useDayName = () => {
  const { t, date } = useI18n(), { config } = useShop()
  return (d: string, opts?: Intl.DateTimeFormatOptions) => d === config.today ? t('today') : d === addDays(config.today, 1) ? t('tomorrow') : date(d, opts)
}

/** The paper ticket. It fills in while you choose and carries the code once you are booked. */
export function TicketCard({ items, barber, date, start, end, price, code, name, footer, printing }: {
  items: Pick<BookedItem, 'name' | 'nameAr' | 'price' | 'id'>[]; barber?: string; date?: string; start?: number; end?: number; price: number; code?: string; name?: string; footer?: ReactNode; printing?: boolean
}) {
  const i = useI18n(), { config } = useShop(), money = (n: number) => i.money(n, config.settings.currency)
  return (
    <motion.article className="ticket" initial={printing ? { y: -40, clipPath: 'inset(0 0 100% 0)' } : false} animate={{ y: 0, clipPath: 'inset(0 0 0% 0)' }} transition={{ duration: .9, ease: [.3, .6, .3, 1] }}>
      <header><Mark size={22} /><b>{i.pick(config.settings.shopName, config.settings.shopNameAr)}</b></header>
      {!items.length ? <p className="muted ticket-empty">{i.t('emptyTicket')}</p> : <>
        <ul>{items.map(x => <li key={x.id}><span>{i.of(x)}</span><span className="num">{money(x.price)}</span></li>)}</ul>
        <dl>
          {date && <div><dt>{i.t('date')}</dt><dd>{i.date(date)}</dd></div>}
          {start !== undefined && <div><dt>{i.t('time')}</dt><dd className="num"><bdi dir="ltr">{i.time(start)}{end ? `–${i.time(end)}` : ''}</bdi></dd></div>}
          {barber && <div><dt>{i.t('barber')}</dt><dd>{barber}</dd></div>}
          {name && <div><dt>{i.t('name')}</dt><dd><bdi>{name}</bdi></dd></div>}
        </dl>
        <div className="ticket-total"><span>{i.t('total')}</span><strong className="num">{money(price)}</strong></div>
        {code && <div className="ticket-code"><span>{i.t('code')}</span><strong dir="ltr">{code}</strong></div>}
      </>}
      {footer}
    </motion.article>
  )
}

export function TimePicker({ serviceIds, barberId, length, value, onPick }: { serviceIds: string[]; barberId: string; length?: number; value: { date: string; start: number | null }; onPick: (v: { date: string; start: number | null }) => void }) {
  const { t, date: fmt, time, rtl, lang } = useI18n(), dayName = useDayName()
  const [days, setDays] = useState<DayInfo[] | null>(null), [slots, setSlots] = useState<Slot[] | null>(null), [failed, setFailed] = useState(false), [n, setN] = useState(0)
  const strip = useRef<HTMLDivElement>(null), query = `services=${serviceIds.join(',')}&barber=${barberId}${length ? `&length=${length}` : ''}`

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
    api<Slot[]>('GET', `slots?${query}&date=${value.date}`).then(s => { if (live) { setSlots(s); if (value.start !== null && !s.some(x => x.start === value.start)) onPick({ ...value, start: null }) } }).catch(() => live && setFailed(true))
    return () => { live = false }
  }, [query, value.date, n])

  const slide = (dir: number) => strip.current?.scrollBy({ left: dir * (rtl ? -1 : 1) * strip.current.clientWidth * .8, behavior: 'smooth' })
  const state = days?.find(d => d.date === value.date)?.state
  const groups = [['morning', 0, 720], ['afternoon', 720, 1020], ['evening', 1020, 1441]] as const
  if (failed) return <p className="empty">{t('e_network')} <Button kind="line" small onClick={() => setN(x => x + 1)}>{t('next')}</Button></p>
  return (
    <div className="times">
      <div className="strip-wrap">
        <button type="button" className="icon-btn desk" aria-label={t('back')} onClick={() => slide(-1)}><ArrowLeft className="flip" size={18} /></button>
        <div className="strip" ref={strip}>
          {(days ?? Array.from({ length: 9 }, () => null)).map((d, k) => d ? (
            <button key={d.date} type="button" className={`day day-${d.state}`} aria-pressed={d.date === value.date} disabled={d.state === 'closed'} onClick={() => onPick({ date: d.date, start: null })}>
              <small>{k < 2 ? dayName(d.date) : fmt(d.date, { weekday: 'short' })}</small><b className="num">{Number(d.date.slice(8))}</b><small>{d.state === 'closed' ? t('closed') : d.state === 'full' ? t('full') : d.state === 'few' ? t('few') : fmt(d.date, { month: 'short' })}</small>
            </button>
          ) : <span key={k} className="day ghost" />)}
        </div>
        <button type="button" className="icon-btn desk" aria-label={t('next')} onClick={() => slide(1)}><ArrowRight className="flip" size={18} /></button>
      </div>
      {state === 'closed' ? <p className="empty">{t('dayClosed')}</p> : state === 'full' ? <Waitlist key={value.date + lang} date={value.date} serviceIds={serviceIds} barberId={barberId} />
        : !slots ? <div className="slots" aria-busy="true">{Array.from({ length: 12 }, (_, k) => <span key={k} className="slot ghost" />)}</div>
        : groups.map(([label, from, to]) => { const list = slots.filter(s => s.start >= from && s.start < to); return list.length > 0 && (
          <section key={label}><h3>{t(label)}</h3><div className="slots">{list.map(s => <button key={s.start} type="button" className="slot num" aria-pressed={s.start === value.start} onClick={() => onPick({ ...value, start: s.start })}>{time(s.start)}</button>)}</div></section>
        ) })}
    </div>
  )
}

function Waitlist({ date, serviceIds, barberId }: { date: string; serviceIds: string[]; barberId: string }) {
  const { t, lang, date: fmt } = useI18n(), run = useRun(), [name, setName] = useState(''), [phone, setPhone] = useState(''), [done, setDone] = useState(false)
  if (done) return <p className="empty">{t('waitlistDone', { d: fmt(date) })}</p>
  return (
    <form className="panel waitlist" onSubmit={e => { e.preventDefault(); void run(async () => { await api('POST', 'waitlist', { name, phone, serviceIds, barberId, date, lang }); setDone(true) }) }}>
      <h3>{t('dayFull')}</h3><p className="muted">{t('waitlistHint')}</p>
      <div className="grid2"><Field label={t('name')} value={name} onChange={e => setName(e.target.value)} autoComplete="name" /><Field label={t('phone')} value={phone} onChange={e => setPhone(e.target.value)} type="tel" autoComplete="tel" dir="ltr" /></div>
      <Button type="submit" busy={run.busy}>{t('waitlistAsk')}</Button>
    </form>
  )
}
