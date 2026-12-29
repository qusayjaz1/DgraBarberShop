import { motion } from 'motion/react'
import { Ban, CalendarPlus, UserPlus } from 'lucide-react'
import { useState } from 'react'
import type { Booking, QueueEntry } from '../../shared/types.ts'
import { useI18n } from '../lib/i18n.tsx'
import { Status } from '../customer/my.tsx'
import { Button, ease, Face, Rolling, Sheet } from '../ui.tsx'
import { AddSheet, type AddKind } from './add-sheet.tsx'
import { useAct, useStaff } from './state.tsx'

export function Today() {
  const i = useI18n(), { t } = i, { s, owner } = useStaff(), [add, setAdd] = useState<AddKind | ''>('')
  const list = s.bookings.filter(b => b.date === s.today && b.status !== 'cancelled').sort((a, b) => a.start - b.start)
  const next = list.filter(b => b.status === 'booked'), past = list.filter(b => b.status === 'done' || b.status === 'noshow').reverse()
  const chairs = s.barbers.filter(b => b.active && (owner || b.id === s.session.barberId)), taken = list.reduce((n, b) => n + (b.payment?.amount ?? 0), 0)
  return (
    <>
      <header className="desk-head"><h1>{i.date(s.today, { weekday: 'long', day: 'numeric', month: 'long' })}</h1>
        <div className="row"><Button onClick={() => setAdd('booking')}><CalendarPlus size={18} />{t('addBooking')}</Button><Button kind="line" onClick={() => setAdd('queue')}><UserPlus size={18} />{t('addWalkin')}</Button><Button kind="line" onClick={() => setAdd('block')}><Ban size={18} />{t('blockTime')}</Button></div></header>
      <dl className="tally"><div><dt>{t('bookedToday')}</dt><dd><Rolling value={next.length} /></dd></div><div><dt>{t('doneToday')}</dt><dd><Rolling value={past.filter(b => b.status === 'done').length} /></dd></div><div><dt>{t('takenToday')}</dt><dd className="num">{i.money(taken, s.settings.currency)}</dd></div></dl>
      <ul className="chairs">{chairs.map(b => <Chair key={b.id} id={b.id} next={next.find(x => x.barberId === b.id)} now={list.find(x => x.barberId === b.id && x.status === 'inChair')} />)}</ul>
      <div className="today-cols">
        <section><h2>{t('upNext')}</h2>{next.length ? <ul className="rows">{next.map(b => <Row key={b.id} b={b} />)}</ul> : <p className="empty">{t('noBookings')}</p>}
          {past.length > 0 && <><h2 className="later">{t('earlier')}</h2><ul className="rows">{past.map(b => <Row key={b.id} b={b} />)}</ul></>}</section>
        <section className="first-s"><h2>{t('queue')}</h2>{s.queue.length ? <ul className="rows">{s.queue.map(e => <Waiting key={e.id} e={e} />)}</ul> : <p className="empty">{t('queueEmpty')}</p>}</section>
      </div>
      {add && <AddSheet kind={add} onClose={() => setAdd('')} />}
    </>
  )
}

function Chair({ id, now, next }: { id: string; now?: Booking; next?: Booking }) {
  const i = useI18n(), { t } = i, { s, open } = useStaff(), act = useAct(), b = s.barbers.find(x => x.id === id)!
  const left = now ? now.end - s.now : 0, part = now ? Math.min(1, Math.max(.02, (s.now - now.start) / Math.max(1, now.end - now.start))) : 0
  return (
    <li className={now ? 'chair on' : 'chair'}>
      <header><Face name={i.of(b)} photo={b.photo} size={36} /><b>{i.of(b)}</b>{now && <span className={left < 0 ? 'num over' : 'num'}>{left < 0 ? t('minOver', { n: -left }) : t('minLeft', { n: left })}</span>}</header>
      {now ? <><button type="button" className="chair-who" onClick={() => open(now)}><strong><bdi>{now.name}</bdi></strong><span>{i.names(now.items)}</span>{now.note && <span><bdi>{now.note}</bdi></span>}</button>
        <div className="progress" role="img" aria-label={`${Math.round(part * 100)}%`}><motion.i initial={{ scaleX: 0 }} animate={{ scaleX: part }} transition={{ duration: .8, ease }} /></div><Button kind="light" onClick={() => open(now)}>{t('finish')}</Button></>
        : <><p className="chair-who"><strong>{t('chairFree')}</strong><span>{next ? <>{t('untilNext', { t: i.time(next.start) })}{t('comma')}<bdi>{next.name}</bdi></> : t('nothingNext')}</span></p>{next && <Button kind="line" busy={act.busy} onClick={() => act('POST', 'staff/bookings/' + next.id, { action: 'start' })}>{t('start')}</Button>}</>}
    </li>
  )
}

export function Row({ b, day }: { b: Booking; day?: boolean }) {
  const i = useI18n(), { t } = i, { s, owner, open } = useStaff(), late = b.status === 'booked' && b.date === s.today && b.start + 5 < s.now
  return (
    <motion.li layout="position" transition={{ duration: .25, ease }}><button type="button" className="line" onClick={() => open(b)}>
      <span className="line-time num">{day && <small>{i.date(b.date, { day: 'numeric', month: 'short' })}</small>}{i.time(b.start)}</span>
      <span className="grow"><b><bdi>{b.name}</bdi></b><small>{i.names(b.items)}{owner && <>{t('comma')}{i.of(s.barbers.find(x => x.id === b.barberId))}</>}</small></span>
      {b.payment ? <span className="num">{i.money(b.payment.amount, s.settings.currency)}</span> : late ? <span className="status status-noshow">{t('late')}</span> : b.status !== 'booked' && <Status s={b.status} />}
    </button></motion.li>
  )
}

function Waiting({ e }: { e: QueueEntry }) {
  const i = useI18n(), { t } = i, { s, owner } = useStaff(), act = useAct(), [pick, setPick] = useState(false)
  const idle = s.barbers.filter(b => b.active && !s.bookings.some(x => x.barberId === b.id && x.date === s.today && x.status === 'inChair')), seat = (barberId: string) => act('POST', 'staff/queue/' + e.id, { action: 'seat', barberId })
  return (
    <li className="waiting"><div className="grow"><b><bdi>{e.name}</bdi></b>{e.status === 'called' && <span className="status status-noshow">{t('calledTag')}</span>}<small>{i.names(s.services.filter(x => e.serviceIds.includes(x.id)))}{t('comma')}{t('waitedMin', { n: Math.max(0, Math.round((Date.now() - Date.parse(e.joinedAt)) / 60000)) })}{e.barberId !== 'any' && <>{t('comma')}{i.of(s.barbers.find(b => b.id === e.barberId))}</>}</small></div>
      <div className="row"><Button small busy={act.busy} onClick={() => owner ? setPick(true) : seat(s.session.barberId)}>{t('seat')}</Button>{e.status === 'waiting' && <Button small kind="line" onClick={() => act('POST', 'staff/queue/' + e.id, { action: 'call' })}>{t('callIn')}</Button>}<Button small kind="quiet" onClick={() => act('POST', 'staff/queue/' + e.id, { action: 'remove' })}>{t('remove')}</Button></div>
      {pick && <Sheet title={t('seatWith')} onClose={() => setPick(false)}><ul className="choices">{s.barbers.filter(b => b.active).map(b => <li key={b.id}><button type="button" className="choice" disabled={!idle.includes(b)} onClick={() => { setPick(false); void seat(b.id) }}><Face name={i.of(b)} photo={b.photo} /><span className="grow"><b>{i.of(b)}</b><small className="muted">{t(idle.includes(b) ? 'chairFree' : 'st_inChair')}</small></span></button></li>)}</ul></Sheet>}
    </li>
  )
}
