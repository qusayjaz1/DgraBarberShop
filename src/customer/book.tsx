import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, CalendarPlus, Check, Download } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { CustomerBooking } from '../../shared/types.ts'
import { hhmm } from '../../shared/time.ts'
import { FadeHead, type Fade } from '../fade-head.tsx'
import { api } from '../lib/api.ts'
import { remembered, tickets, useShop } from '../lib/data.tsx'
import { useI18n } from '../lib/i18n.tsx'
import { go, handoff } from '../lib/router.ts'
import { Area, Button, ease, Face, Field, useRun } from '../ui.tsx'
import { TicketCard, TimePicker } from './parts.tsx'

export function Book() {
  const i = useI18n(), { t } = i, { config: c, refresh } = useShop(), run = useRun(), top = useRef<HTMLHeadingElement>(null)
  const start = useMemo(() => handoff, [])
  const [step, setStep] = useState(0), [dir, setDir] = useState(1)
  const [serviceIds, setServices] = useState<string[]>(() => (start.serviceIds ?? (start.serviceId ? [start.serviceId] : [])).filter(id => c.services.some(s => s.id === id)))
  const [barberId, setBarber] = useState(() => start.barberId && c.barbers.some(b => b.id === start.barberId) ? start.barberId : ''), [fade, setFade] = useState<Fade | ''>(start.fade ?? '')
  const [when, setWhen] = useState<{ date: string; start: number | null }>({ date: '', start: null })
  const [name, setName] = useState(remembered.get('name')), [phone, setPhone] = useState(remembered.get('phone')), [note, setNote] = useState(''), [tried, setTried] = useState(false)
  const [done, setDone] = useState<CustomerBooking['booking'] | null>(null)

  const items = serviceIds.map(id => c.services.find(s => s.id === id)!).filter(Boolean), price = items.reduce((n, x) => n + x.price, 0), length = items.reduce((n, x) => n + x.duration, 0)
  const able = c.barbers.filter(b => !b.serviceIds || serviceIds.every(s => b.serviceIds!.includes(s))), barber = c.barbers.find(b => b.id === barberId)
  const ready = [items.length > 0, !!barberId && (barberId === 'any' || able.some(b => b.id === barberId)), when.start !== null, true][step]
  const move = (to: number) => { setDir(to > step ? 1 : -1); setStep(to) }
  const first = useRef(true)
  useEffect(() => { if (first.current) { first.current = false; return } top.current?.focus({ preventScroll: true }); scrollTo({ top: 0, behavior: 'smooth' }) }, [step, done])

  const submit = () => {
    setTried(true)
    if (!name.trim() || phone.replace(/\D/g, '').length < 9) return
    void run(async () => {
      try {
        const r = await api<CustomerBooking>('POST', 'bookings', { name, phone, serviceIds, barberId, ...when, lang: i.lang, note: [fade && t(fade), note.trim()].filter(Boolean).join('. ') })
        tickets.add({ code: r.booking.code, phone }); remembered.set('name', name); remembered.set('phone', phone); setDone(r.booking); void refresh()
      } catch (e) { if ((e as Error).message === 'taken') { setWhen(w => ({ ...w, start: null })); move(2) } throw e }
    })
  }
  if (done) return <Booked booking={done} heading={top} />

  const titles = ['step1', 'step2', 'step3', 'step4'] as const
  return (
    <div className="wrap booking">
      <div className="booking-main">
        <div className="steps" role="img" aria-label={t('stepOf', { n: step + 1 })}>{titles.map((k, n) => <i key={k} className={n <= step ? 'on' : ''} />)}</div>
        <div className="booking-head">{step > 0 && <button type="button" className="icon-btn" aria-label={t('back')} onClick={() => move(step - 1)}><ArrowLeft size={20} className="flip" /></button>}<h1 ref={top} tabIndex={-1}>{t(titles[step])}</h1></div>
        <AnimatePresence mode="wait" initial={false} custom={dir}>
          <motion.div key={step} initial={{ opacity: 0, x: dir * (i.rtl ? -28 : 28) }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * (i.rtl ? 28 : -28) }} transition={{ duration: .22, ease }}>
            {step === 0 && <>
              <p className="muted">{t('step1hint')}</p>
              <ul className="choices">{c.services.map(s => { const on = serviceIds.includes(s.id); return <li key={s.id}><button type="button" className="choice" aria-pressed={on} onClick={() => setServices(l => on ? l.filter(x => x !== s.id) : [...l, s.id])}><span className="tick">{on && <Check size={16} />}</span><span className="grow"><b>{i.of(s)}</b><small className="muted num">{t('min', { n: s.duration })}</small></span><strong className="num">{i.money(s.price, c.settings.currency)}</strong></button></li> })}</ul>
              <h2 className="sub">{t('fadeQ')}</h2>
              <div className="fades">{(['low', 'mid', 'high'] as const).map(f => <button key={f} type="button" aria-pressed={fade === f} onClick={() => setFade(fade === f ? '' : f)}><FadeHead fade={f} strokes={1700} label="" /><span>{t(f)}</span></button>)}</div>
            </>}
            {step === 1 && <ul className="choices">
              <li><button type="button" className="choice" aria-pressed={barberId === 'any'} onClick={() => { setBarber('any'); setWhen({ date: '', start: null }) }}><span className="tick">{barberId === 'any' && <Check size={16} />}</span><span className="grow"><b>{t('anyone')}</b><small className="muted">{t('anyoneHint')}</small></span></button></li>
              {able.map(b => <li key={b.id}><button type="button" className="choice" aria-pressed={barberId === b.id} onClick={() => { setBarber(b.id); setWhen({ date: '', start: null }) }}><span className="tick">{barberId === b.id && <Check size={16} />}</span><Face name={i.of(b)} photo={b.photo} /><span className="grow"><b>{i.of(b)}</b><small className="muted">{i.pick(b.specialty, b.specialtyAr)}</small></span></button></li>)}
            </ul>}
            {step === 2 && <TimePicker serviceIds={serviceIds} barberId={barberId} value={when} onPick={setWhen} />}
            {step === 3 && <form id="details" className="stack" noValidate onSubmit={e => { e.preventDefault(); submit() }}>
              <Field label={t('name')} value={name} onChange={e => setName(e.target.value)} autoComplete="name" maxLength={60} dir="auto" error={tried && !name.trim() ? t('e_name') : ''} />
              <Field label={t('phone')} value={phone} onChange={e => setPhone(e.target.value)} type="tel" inputMode="tel" autoComplete="tel" dir="ltr" hint={t('phoneHint')} error={tried && phone.replace(/\D/g, '').length < 9 ? t('e_phone') : ''} />
              <Area label={t('note')} hint={t('noteHint')} value={note} onChange={setNote} rows={2} max={160} auto />
            </form>}
          </motion.div>
        </AnimatePresence>
      </div>
      <aside className="booking-side">
        <TicketCard items={items} barber={barberId === 'any' ? t('anyone') : i.of(barber)} date={when.start !== null ? when.date : undefined} start={when.start ?? undefined} end={when.start !== null ? when.start + length : undefined} price={price} />
      </aside>
      <div className="dock"><span className="dock-sum"><small className="muted">{when.start !== null ? <>{i.date(when.date, { weekday: 'short', day: 'numeric', month: 'short' })} <bdi className="num">{hhmm(when.start)}</bdi></> : items.length ? i.names(items) : t('step1hint')}</small>{items.length > 0 && <strong className="num">{i.money(price, c.settings.currency)}</strong>}</span>
        {step < 3 ? <Button disabled={!ready} onClick={() => move(step === 0 && start.barberId === barberId && able.some(b => b.id === barberId) ? 2 : step + 1)}>{t('next')}</Button> : <Button type="submit" form="details" busy={run.busy}>{t('confirm')}</Button>}
      </div>
    </div>
  )
}

function Booked({ booking: b, heading }: { booking: CustomerBooking['booking']; heading: React.RefObject<HTMLHeadingElement | null> }) {
  const i = useI18n(), { t } = i, { config: c } = useShop(), barber = i.of(c.barbers.find(x => x.id === b.barberId)), cal = calendarLinks(b, i.pick(c.settings.shopName, c.settings.shopNameAr), i.names(b.items), i.pick(c.settings.address, c.settings.addressAr), c.settings.timezone)
  return (
    <div className="wrap booked">
      <div><h1 ref={heading} tabIndex={-1}>{t('booked')}</h1><p className="lead">{t('bookedText')}</p>
        <div className="row"><Button onClick={() => go('my', { code: b.code, phone: b.phone })}>{t('seeBooking')}</Button><a className="btn btn-line" href={cal.google} target="_blank" rel="noreferrer"><CalendarPlus size={18} />{t('googleCal')}</a>{!__DEMO__ && <a className="btn btn-line" href={cal.ics} download="booking.ics"><Download size={18} />{t('icsCal')}</a>}</div></div>
      <div className="printer"><TicketCard printing {...b} barber={barber} footer={<p className="muted">{t('payAtShop')}</p>} /></div>
    </div>
  )
}

export function calendarLinks(b: Pick<CustomerBooking['booking'], 'date' | 'start' | 'end' | 'code'>, shop: string, what: string, where: string, zone: string) {
  const stamp = (m: number) => `${b.date.replaceAll('-', '')}T${hhmm(m).replace(':', '')}00`, safe = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, ' ')
  const q = new URLSearchParams({ action: 'TEMPLATE', text: `${shop}: ${what}`, dates: `${stamp(b.start)}/${stamp(b.end)}`, ctz: zone, details: b.code, location: where })
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Fadeline//EN', 'BEGIN:VEVENT', `UID:${b.code}@fadeline`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART;TZID=${zone}:${stamp(b.start)}`, `DTEND;TZID=${zone}:${stamp(b.end)}`, `SUMMARY:${safe(`${shop}: ${what}`)}`, `LOCATION:${safe(where)}`, `DESCRIPTION:${b.code}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
  return { google: 'https://calendar.google.com/calendar/render?' + q, ics: 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics) }
}
