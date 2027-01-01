import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, CalendarPlus, Check, Download, UserPlus, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { CustomerBooking, FadeHeight } from '../../shared/types.ts'
import { asDone } from '../../shared/prices.ts'
import { atQuiet, quietOff } from '../../shared/quiet.ts'
import { hhmm, realDay } from '../../shared/time.ts'
import { canFade, tileOf } from '../heads.ts'
import { api } from '../lib/api.ts'
import { useInnerSwipe } from '../lib/drag.ts'
import { remembered, tickets, useShop } from '../lib/data.tsx'
import { useI18n } from '../lib/i18n.tsx'
import { carried, go, friendHere, handoff, keepVia, viaHere } from '../lib/router.ts'
import { Area, Button, CutPic, ease, Face, Field, Select, useRun, useToast } from '../ui.tsx'
import { BookingBell, Deposit } from './ahead.tsx'
import { Roller, TicketCard, TimePicker, useRange, type Picked } from './parts.tsx'
import { PicturePick } from './pictures.tsx'

interface Guest { key: number; name: string; serviceId: string }

/** From "time for your next cut": last time's cut and barber are picked already, when this phone knows that visit. */
export function Book() {
  const [ticket] = useState(() => { const code = carried('again'); if (code) keepVia('back'); return code ? tickets.here().find(x => x.code === code) : undefined }), [ready, setReady] = useState(!ticket)
  useEffect(() => { if (ticket) void api<CustomerBooking>('POST', 'my/find', ticket).then(({ booking: b }) => go('book', { styleId: b.cut?.id, fade: b.cut?.fade, serviceIds: b.items.map(x => x.id), barberId: b.barberId, again: true })).catch(() => {}).then(() => setReady(true)) }, [])
  return ready ? <Steps /> : <div className="wrap booking" aria-busy="true" />
}
function Steps() {
  const i = useI18n(), { t } = i, { config: c, refresh } = useShop(), run = useRun(), top = useRef<HTMLHeadingElement>(null), range = useRange(), money = (n: number) => i.money(n, c.settings.currency)
  const start = useMemo(() => handoff, []), known = (id?: string) => c.services.some(s => s.id === id)
  const [step, setStep] = useState(() => start.again && start.serviceIds?.length && start.serviceIds.every(known) && c.barbers.some(b => b.id === start.barberId && (!b.serviceIds || start.serviceIds!.every(x => b.serviceIds!.includes(x)))) ? 2 : 0), [dir, setDir] = useState(1)
  const [styleId, setStyle] = useState(() => c.styles.some(x => x.id === start.styleId) ? start.styleId! : ''), [fade, setFade] = useState<FadeHeight | ''>(start.fade ?? '')
  const [serviceIds, setServices] = useState<string[]>(() => (start.serviceIds ?? [start.serviceId ?? c.styles.find(x => x.id === start.styleId)?.serviceId ?? '']).filter(known))
  const [guests, setGuests] = useState<Guest[]>([]), key = useRef(0)
  const [barberId, setBarber] = useState(() => start.barberId && c.barbers.some(b => b.id === start.barberId) ? start.barberId : '')
  const [when, setWhen] = useState<Picked>({ date: '', start: null })
  const [name, setName] = useState(remembered.get('name')), [phone, setPhone] = useState(remembered.get('phone')), [note, setNote] = useState(''), [picture, setPicture] = useState(''), toast = useToast(), [tried, setTried] = useState(false)
  const [done, setDone] = useState<CustomerBooking | null>(null)

  const cut = c.styles.find(x => x.id === styleId), service = (id: string) => c.services.find(s => s.id === id)
  // The shop can hide a service while someone is still choosing.
  const party = guests.map(g => known(g.serviceId) ? g : { ...g, serviceId: c.services[0]?.id ?? '' })
  const mine = serviceIds.map(service).filter(x => x !== undefined), items = [...mine, ...party.map(g => service(g.serviceId)).filter(x => x !== undefined)], all = [...new Set(items.map(x => x.id))]
  const able = c.barbers.filter(b => !b.serviceIds || all.every(s => b.serviceIds!.includes(s))), barber = c.barbers.find(b => b.id === barberId)
  // Every barber may have their own price and time. "Anyone" is the lowest price that is free, as the shop's side picks it too.
  const off = when.start === null ? 0 : quietOff(c.settings, when.date, when.start), priced = <T extends (typeof items)[number]>(list: T[], b?: (typeof able)[number]) => atQuiet(list.map(x => asDone(x, b)), off)
  const sums = (b: (typeof able)[number]) => priced(items, b).reduce((n, x) => ({ price: n.price + x.price, length: n.length + x.duration }), { price: 0, length: 0 })
  const open = (barber ? [barber] : when.start !== null && when.who ? able.filter(b => when.who!.includes(b.id)) : able).map(b => ({ b, ...sums(b) })).sort((x, y) => x.price - y.price), pick = open[0]?.b
  const price = open[0]?.price ?? 0, from = !barber && when.start === null && open.some(x => x.price > price), cheap = open.filter(x => x.price === price), length = cheap.every(x => x.length === cheap[0].length) ? cheap[0]?.length : undefined
  const differ = able.some(b => sums(b).price !== sums(able[0]).price || sums(b).length !== sums(able[0]).length), shown = barber ? [barber] : c.barbers
  const named = guests.every(g => g.name.trim())
  const ready = [mine.length > 0, !!barberId && (barberId === 'any' || able.some(b => b.id === barberId)), when.start !== null, true][step]
  const move = (to: number) => { setDir(to > step ? 1 : -1); setStep(to) }
  const forward = () => { if (step === 0 && !named) { setTried(true); return } setTried(false); move(step === 0 && start.barberId === barberId && able.some(b => b.id === barberId) ? 2 : step + 1) }
  // A swipe turns the steps, and only as far as the buttons would.
  useInnerSwipe(way => { if (done) return false; if (way < 0) { if (!step) return false; move(step - 1) } else if (step < 3 && ready) forward(); return true })
  const point = (id: string) => {
    const from = cut?.serviceId, to = id === styleId ? undefined : c.styles.find(x => x.id === id)!
    setStyle(to ? id : ''); setServices(l => [...(to ? [to.serviceId] : []), ...l.filter(x => x !== from && x !== to?.serviceId)])
  }
  const first = useRef(true)
  useEffect(() => { if (first.current) { first.current = false; return } top.current?.focus({ preventScroll: true }); scrollTo({ top: 0, behavior: 'smooth' }) }, [step, done])

  // Each step turns the pole behind the glass a little further.
  useEffect(() => { document.documentElement.style.setProperty('--turn', String(done ? 5 : step)); return () => { document.documentElement.style.removeProperty('--turn') } }, [step, done])

  const submit = () => {
    setTried(true)
    if (!name.trim() || phone.replace(/\D/g, '').length < 9) return
    void run(async () => {
      try {
        const r = await api<CustomerBooking>('POST', 'bookings', { name, phone, serviceIds: mine.map(x => x.id), styleId: cut ? styleId : '', fade: cut && canFade(cut.art) ? fade : '', guests: party.map(g => ({ name: g.name, serviceIds: [g.serviceId] })), barberId, date: when.date, start: when.start, price, lang: i.lang, note, via: viaHere(), friend: friendHere() })
        tickets.add({ code: r.booking.code, phone }); remembered.set('name', name); remembered.set('phone', phone); setDone(r); void refresh()
        // The chair is theirs by now, so a picture that did not go is only that.
        if (picture) await api<CustomerBooking>('POST', 'my/picture', { code: r.booking.code, phone, data: picture }).then(setDone).catch(() => toast(t('picFailed'), true))
      } catch (e) { if ((e as Error).message === 'taken') { setWhen(w => ({ ...w, start: null })); move(2) } if ((e as Error).message === 'priceChanged') await refresh(); throw e }
    })
  }
  if (done) return <Booked data={done} onChange={setDone} heading={top} />

  const titles = ['step1', 'step2', 'step3', 'step4'] as const
  return (
    <div className="wrap booking">
      <div className="booking-main">
        <div className="steps" role="img" aria-label={t('stepOf', { n: step + 1 })}>{titles.map((k, n) => <i key={k} className={n <= step ? 'on' : ''} />)}</div>
        <div className="booking-head">{step > 0 && <button type="button" className="icon-btn" aria-label={t('back')} onClick={() => move(step - 1)}><ArrowLeft size={22} className="flip" /></button>}<h1 ref={top} tabIndex={-1}>{t(titles[step])}</h1></div>
        <AnimatePresence mode="wait" initial={false} custom={dir}>
          <motion.div key={step} initial={{ opacity: 0, x: dir * (i.rtl ? -28 : 28) }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * (i.rtl ? 28 : -28) }} transition={{ duration: .22, ease }}>
            {step === 0 && <div className="stack wide-gap">
              {c.styles.length > 0 && <section><p className="muted">{t('step1hint')}</p>
                <div className="wall">{c.styles.map((x, k) => <button key={x.id} type="button" className="tile" aria-pressed={x.id === styleId} style={{ background: tileOf(x.art) }} onClick={() => point(x.id)}><b className="tile-no num">{k + 1}</b>{x.id === styleId && <span className="tile-tick"><Check size={18} /></span>}<CutPic cut={x} fade={x.id === styleId ? fade : ''} /><span className="tile-name"><span>{i.of(x)}</span></span></button>)}</div></section>}
              {cut && !cut.photo && canFade(cut.art) && <section><h2 className="sub">{t('fadeQ')}</h2>
                <div className="fades">{(['', 'low', 'mid', 'high'] as const).map(f => <button key={f} type="button" aria-pressed={fade === f} onClick={() => setFade(f)}><span className="fade-pic" style={{ background: tileOf(cut.art) }}><CutPic cut={cut} fade={f} /></span><span>{t(f || 'fadeAny')}</span></button>)}</div></section>}
              <section><h2 className="sub">{t('extras')}</h2><p className="muted">{t('extrasHint')}</p>
                <ul className="choices">{c.services.map(s => { const on = serviceIds.includes(s.id); return <li key={s.id}><button type="button" className="choice" aria-pressed={on} onClick={() => { setServices(l => on ? l.filter(x => x !== s.id) : [...l, s.id]); if (on && cut?.serviceId === s.id) setStyle('') }}><span className="tick">{on && <Check size={16} />}</span><span className="grow"><b>{i.of(s)}</b><small className="muted num">{range(s, shown).time}</small></span><strong className="num">{range(s, shown).price}</strong></button></li> })}</ul></section>
              <section><h2 className="sub">{t('together')}</h2><p className="muted">{t('togetherHint')}</p>
                <AnimatePresence initial={false}>{party.map((g, k) => <motion.div key={g.key} className="guest" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: .2, ease }}>
                  <Field label={`${t('personN', { n: k + 2 })}${t('comma')}${t('name')}`} value={g.name} dir="auto" maxLength={60} autoComplete="off" error={tried && !g.name.trim() ? t('e_name') : ''} onChange={e => setGuests(l => l.map(x => x.key === g.key ? { ...x, name: e.target.value } : x))} />
                  <Select label={t('extras')} value={g.serviceId} onChange={v => setGuests(l => l.map(x => x.key === g.key ? { ...x, serviceId: v } : x))} options={c.services.map(s => ({ value: s.id, label: `${i.of(s)} (${range(s, shown).price})` }))} />
                  <button type="button" className="icon-btn" aria-label={`${t('remove')} ${t('personN', { n: k + 2 })}`} onClick={() => setGuests(l => l.filter(x => x.key !== g.key))}><X size={20} /></button></motion.div>)}</AnimatePresence>
                {guests.length < 3 && <Button kind="line" onClick={() => setGuests(l => [...l, { key: ++key.current, name: '', serviceId: serviceIds[0] ?? c.services[0].id }])}><UserPlus size={18} />{t('addPerson')}</Button>}</section>
            </div>}
            {step === 1 && <ul className="choices">
              <li><button type="button" className="choice" aria-pressed={barberId === 'any'} onClick={() => { setBarber('any'); setWhen({ date: '', start: null }) }}><span className="tick">{barberId === 'any' && <Check size={16} />}</span><span className="grow"><b>{t('anyone')}</b><small className="muted">{t(differ ? 'anyoneLeast' : 'anyoneHint')}</small></span></button></li>
              {able.map(b => <li key={b.id}><button type="button" className="choice" aria-pressed={barberId === b.id} onClick={() => { setBarber(b.id); setWhen({ date: '', start: null }) }}><span className="tick">{barberId === b.id && <Check size={16} />}</span><Face name={i.of(b)} photo={b.photo} size={56} /><span className="grow"><b>{i.of(b)}</b><small className="muted">{i.text(b, 'specialty')}{differ && <>{i.text(b, 'specialty') && t('comma')}<span className="num">{t('min', { n: sums(b).length })}</span></>}</small></span>{differ && <strong className="num">{money(sums(b).price)}</strong>}</button></li>)}
            </ul>}
            {step === 2 && <TimePicker serviceIds={all} each={items.map(x => x.id)} barberId={barberId} value={when} onPick={setWhen} />}
            {step === 3 && <form id="details" className="stack" noValidate onSubmit={e => { e.preventDefault(); submit() }}>
              <Field label={t('name')} value={name} onChange={e => setName(e.target.value)} autoComplete="name" maxLength={60} dir="auto" error={tried && !name.trim() ? t('e_name') : ''} />
              <Field label={t('phone')} value={phone} onChange={e => setPhone(e.target.value)} type="tel" inputMode="tel" autoComplete="tel" dir="ltr" hint={t('phoneHint')} error={tried && phone.replace(/\D/g, '').length < 9 ? t('e_phone') : ''} />
              <Area label={t('note')} hint={t('noteHint')} value={note} onChange={setNote} rows={2} max={160} auto />
              <PicturePick value={picture} onPick={setPicture} />
              {c.settings.depositAsk > 0 && mine.length > 0 && <p className={c.settings.depositMissed ? 'muted' : 'ahead'}>{t(c.settings.depositMissed ? 'dueMaybe' : 'dueNotice', { n: money(Math.min(c.settings.depositAsk, priced(mine, pick).reduce((n, x) => n + x.price, 0))) })}</p>}
            </form>}
          </motion.div>
        </AnimatePresence>
      </div>
      <aside className="booking-side">
        <TicketCard items={priced(items, pick)} from={from} cut={cut && { ...cut, fade }} people={guests.map(g => g.name.trim()).filter(Boolean)} barber={barberId === 'any' ? t('anyone') : i.of(barber)} date={when.start !== null ? when.date : undefined} start={when.start ?? undefined} end={when.start !== null && length ? when.start + length : undefined} price={price} />
      </aside>
      <div className="dock"><span className="dock-sum"><small className="muted">{when.start !== null ? <>{i.day(when.date, when.start, { weekday: 'short', day: 'numeric', month: 'short' })} <bdi className="num">{hhmm(when.start)}</bdi></> : items.length ? cut ? i.of(cut) : i.names(mine) : t('step1')}</small>{items.length > 0 && <strong className="num">{from ? t('fromPrice', { n: money(price) }) : money(price)}</strong>}</span>
        {step < 3 ? <Button disabled={!ready} onClick={forward}>{t('next')}</Button> : <Button type="submit" form="details" busy={run.busy}>{t('confirm')}</Button>}
      </div>
    </div>
  )
}

function Booked({ data, onChange, heading }: { data: CustomerBooking; onChange: (r: CustomerBooking) => void; heading: React.RefObject<HTMLHeadingElement | null> }) {
  const i = useI18n(), { t } = i, { config: c } = useShop(), b = data.booking, all = data.party.length > 1 ? data.party : null, visit = { ...b, items: all ? all.flatMap(p => p.items) : b.items, start: Math.min(b.start, ...(all ?? []).map(p => p.start)), end: Math.max(b.end, ...(all ?? []).map(p => p.end)), price: all ? all.reduce((n, p) => n + p.price, 0) : b.price }, barber = i.of(c.barbers.find(x => x.id === b.barberId)), cal = calendarLinks(visit, i.text(c.settings, 'shopName'), i.names(visit.items), i.text(c.settings, 'address'), c.settings.timezone)
  return (
    <div className="wrap booked">
      <div><div className="booked-say"><h1 ref={heading} tabIndex={-1}>{t('booked')}</h1><p className="lead">{t('bookedText')}</p>
        {data.party.length > 1 && <Party data={data} />}<Deposit data={data} onChange={onChange} /></div>
        <div className="booked-do"><div className="row"><Button onClick={() => go('my', { code: b.code, phone: b.phone })}>{t('seeBooking')}</Button><a className="btn btn-line" href={cal.google} target="_blank" rel="noreferrer"><CalendarPlus size={18} />{t('googleCal')}</a>{!__DEMO__ && <a className="btn btn-line" href={cal.ics} download="booking.ics"><Download size={18} />{t('icsCal')}</a>}</div>
        <BookingBell data={data} onChange={onChange} /></div></div>
      <Roller><TicketCard {...visit} people={data.party.filter(p => p.code !== b.code).map(p => p.name)} barber={barber} footer={<p className="muted">{t('payAtShop')}</p>} /></Roller>
    </div>
  )
}

/** Everyone in a group, each with a time and a code of their own. */
export function Party({ data, total }: { data: CustomerBooking; total?: boolean }) {
  const { t, time, date, money } = useI18n(), { config: c } = useShop(), apart = data.party.some(p => p.date !== data.party[0].date), live = data.party.filter(p => p.status !== 'cancelled')
  return <><ul className="party" aria-label={t('people')}>{data.party.map(p => <li key={p.code} className={p.status === 'cancelled' ? 'gone' : ''}><span className="num">{time(p.start)}</span><b><bdi>{p.name}</bdi>{apart && <small className="muted num">{date(p.date, { weekday: 'short', day: 'numeric', month: 'short' })}</small>}</b><span dir="ltr" className="num">{p.code}</span></li>)}</ul>{total && live.length > 1 && <p className="party-total"><span>{t('total')}</span><strong className="num">{money(live.reduce((n, p) => n + p.price, 0), c.settings.currency)}</strong></p>}</>
}

export function calendarLinks(b: Pick<CustomerBooking['booking'], 'date' | 'start' | 'end' | 'code'>, shop: string, what: string, where: string, zone: string) {
  const stamp = (m: number) => `${realDay(b.date, m).date.replaceAll('-', '')}T${hhmm(m).replace(':', '')}00`, safe = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, ' ')
  const q = new URLSearchParams({ action: 'TEMPLATE', text: `${shop}: ${what}`, dates: `${stamp(b.start)}/${stamp(b.end)}`, ctz: zone, details: b.code, location: where })
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Fadeline//EN', 'BEGIN:VEVENT', `UID:${b.code}@fadeline`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART;TZID=${zone}:${stamp(b.start)}`, `DTEND;TZID=${zone}:${stamp(b.end)}`, `SUMMARY:${safe(`${shop}: ${what}`)}`, `LOCATION:${safe(where)}`, `DESCRIPTION:${b.code}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
  return { google: 'https://calendar.google.com/calendar/render?' + q, ics: 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics) }
}
