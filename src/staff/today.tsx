import { motion } from 'motion/react'
import { Ban, CalendarPlus, Hourglass, UserPlus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Booking, QueueEntry, StaffBarber } from '../../shared/types.ts'
import { behindOn } from '../../shared/late.ts'
import { blocked, dayFor } from '../../shared/slots.ts'
import { weekday } from '../../shared/time.ts'
import { useI18n } from '../lib/i18n.tsx'
import { Status } from '../customer/my.tsx'
import { BellRow, useBell } from '../bell.tsx'
import { remembered } from '../lib/data.tsx'
import { tileOf } from '../heads.ts'
import { Button, CutPic, ease, Face, Rolling, Sheet } from '../ui.tsx'
import { BehindSheet } from './behind.tsx'
import { GuideCard } from './guide.tsx'
import { AddSheet, type AddKind } from './add-sheet.tsx'
import { GoalCard } from './goal.tsx'
import { TillCard } from './till.tsx'
import { useAct, useStaff } from './state.tsx'

export function Today() {
  const i = useI18n(), { t } = i, { s, owner } = useStaff(), [add, setAdd] = useState<AddKind | ''>(''), [slow, setSlow] = useState(false)
  // Offered at the top until it is answered, then it waits at the foot of the page.
  const bell = useBell('staff', {}), [later, setLater] = useState(() => !!remembered.get('bell-later')), ask = !later && !s.guide && (bell.state === 'off' || bell.state === 'home')
  const list = s.bookings.filter(b => b.date === s.today && b.status !== 'cancelled').sort((a, b) => a.start - b.start)
  const next = list.filter(b => b.status === 'booked'), past = list.filter(b => b.status === 'done' || b.status === 'noshow').reverse()
  const check = s.bookings.filter(b => b.saidPaid && b.due && !b.deposit && b.status === 'booked' && b.date >= s.today).sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start)
  const team = s.barbers.filter(b => (owner || b.id === s.session.barberId) && (b.active || list.some(x => x.barberId === b.id)))
  return (
    <>
      <header className="desk-head"><h1>{i.date(s.today, { weekday: 'long', day: 'numeric', month: 'long' })}</h1>
        <div className="row"><Button onClick={() => setAdd('booking')}><CalendarPlus size={18} />{t('addBooking')}</Button><Button kind="line" onClick={() => setAdd('queue')}><UserPlus size={18} />{t('addWalkin')}</Button><Button kind="line" onClick={() => setAdd('block')}><Ban size={18} />{t('blockTime')}</Button>{team.some(b => b.active) && <Button kind="line" onClick={() => setSlow(true)}><Hourglass size={18} />{t('behindBtn')}</Button>}</div></header>
      <dl className="tally"><div><dt>{t('bookedToday')}</dt><dd><Rolling value={next.length} /></dd></div><div><dt>{t('doneToday')}</dt><dd><Rolling value={past.filter(b => b.status === 'done').length} /></dd></div><div><dt>{t('takenToday')}</dt><dd className="num">{i.money(s.taken, s.settings.currency)}</dd></div></dl>
      <GuideCard />
      {owner && <TillCard />}
      {ask && <BellRow bell={bell} why="bellStaff" onLater={() => { remembered.set('bell-later', '1'); setLater(true) }} />}
      {check.length > 0 && <section className="stack"><h2>{t('dueToCheck')}</h2><ul className="rows">{check.map(b => <Row key={b.id} b={b} day />)}</ul></section>}
      <Board team={team} list={list} />
      <GoalCard />
      <div className="today-cols">
        <section><h2>{t('upNext')}</h2>{next.length ? <ul className="rows">{next.slice(0, 8).map(b => <Row key={b.id} b={b} />)}</ul> : <p className="empty">{t('noBookings')}</p>}
          {past.length > 0 && <><h2 className="later">{t('earlier')}</h2><ul className="rows">{past.map(b => <Row key={b.id} b={b} />)}</ul></>}</section>
        <section className="first-s"><h2>{t('queue')}</h2>{s.queue.length ? <ul className="rows">{s.queue.map(e => <Waiting key={e.id} e={e} />)}</ul> : <p className="empty">{t('queueEmpty')}</p>}</section>
      </div>
      {!ask && <BellRow bell={bell} why="bellStaff" />}
      {add && <AddSheet kind={add} onClose={() => setAdd('')} />}
      {slow && <BehindSheet team={team.filter(b => b.active)} onClose={() => setSlow(false)} />}
    </>
  )
}

const HOUR = 148
/** The day as one lane per chair, with the hours running along it and a red line at now. */
function Board({ team, list }: { team: StaffBarber[]; list: Booking[] }) {
  const i = useI18n(), { t } = i, { s, open } = useStaff(), box = useRef<HTMLDivElement>(null), day = s.settings.dates.find(d => d.date === s.today) ?? s.settings.hours[weekday(s.today)], open24 = team.map(b => dayFor(s, b, s.today)).filter(h => h !== null), blocks = s.blocks.filter(b => b.date === s.today).map(blocked)
  const first = Math.floor(Math.min(day.closed ? 540 : day.open, ...open24.map(h => h.start), ...list.map(b => b.start)) / 60), last = Math.ceil(Math.max(day.closed ? 1080 : day.close, ...open24.map(h => h.end), ...list.map(b => b.end)) / 60)
  const x = (m: number) => (Math.min(last * 60, Math.max(first * 60, m)) - first * 60) / 60 * HOUR, now = s.now >= first * 60 && s.now <= last * 60
  useEffect(() => { box.current?.scrollTo({ left: (i.rtl ? -1 : 1) * Math.max(0, x(s.now) - 120) }) }, [i.rtl])
  return (
    <div className="board" ref={box} role="group" aria-label={t('today')} tabIndex={0}>
      <div className="board-in" style={{ '--track': (last - first) * HOUR + 'px', '--hour': HOUR + 'px' } as React.CSSProperties}>
        <div className="lane-hours" aria-hidden="true">{Array.from({ length: last - first }, (_, k) => <span key={k} className="num" style={{ insetInlineStart: k * HOUR }}>{i.time((first + k) * 60)}</span>)}</div>
        {team.map(b => {
          const mine = list.filter(z => z.barberId === b.id), h = dayFor(s, b, s.today), on = mine.find(z => z.status === 'inChair'), next = mine.find(z => z.status === 'booked')
          return (
            <div key={b.id} className="lane">
              <LaneHead b={b} on={on} next={next} />
              <div className="lane-track">
                {(h ? [[first * 60, h.start], ...(h.rest ? [[h.rest.start, h.rest.end]] : []), [h.end, last * 60]] : [[first * 60, last * 60]]).filter(([a, z]) => z > a).map(([a, z]) => <i key={a} className="lane-off" style={{ insetInlineStart: x(a), inlineSize: x(z) - x(a) }} />)}
                {now && <i className="lane-now" style={{ insetInlineStart: x(s.now) }} />}
                {blocks.filter(z => !z.barberId || z.barberId === b.id).map(z => x(z.end) > x(z.start) && <span key={z.id} className="lane-block" style={{ insetInlineStart: x(z.start), inlineSize: x(z.end) - x(z.start) - 2 }}><bdi>{z.reason || t('blocked')}</bdi></span>)}
                {mine.map(z => <button key={z.id} type="button" className={`lane-item is-${z.status}`} style={{ insetInlineStart: x(z.start), inlineSize: Math.max(44, x(z.end) - x(z.start) - 2) }} onClick={() => open(z)}><b><bdi>{z.name}</bdi></b><small className="num">{i.time(z.start)}{z.status === 'booked' && z.late ? <>{t('comma')}{t('lateBadge', { n: z.late })}</> : null}{t('comma')}{i.names(z.items)}</small></button>)}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function LaneHead({ b, on, next }: { b: StaffBarber; on?: Booking; next?: Booking }) {
  const i = useI18n(), { t } = i, { s, open } = useStaff(), act = useAct(), left = on ? on.end - s.now : 0, behind = behindOn(b, s.today)
  return (
    <div className="lane-head"><Face name={i.of(b)} photo={b.photo} size={44} /><span className="grow"><b>{i.of(b)}</b><small className={left < 0 ? 'num over' : 'num'}>{on ? left < 0 ? t('minOver', { n: -left }) : t('minLeft', { n: left }) : next ? t('untilNext', { t: i.time(next.start) }) : t('chairFree')}</small>{behind > 0 && <span className="status status-noshow num">{t('behindBadge', { n: behind })}</span>}</span>
      {on ? <Button small onClick={() => open(on)}>{t('finish')}</Button> : next && <Button small kind="line" busy={act.busy} aria-label={`${t('start')}: ${next.name}`} onClick={() => act('POST', 'staff/bookings/' + next.id, { action: 'start' })}>{t('start')}</Button>}</div>
  )
}

export function Row({ b, day }: { b: Booking; day?: boolean }) {
  const i = useI18n(), { t } = i, { s, owner, open } = useStaff(), late = b.status === 'booked' && b.date === s.today && b.start + 5 < s.now
  return (
    <motion.li layout="position" transition={{ duration: .25, ease }}><button type="button" className="line" onClick={() => open(b)}>
      <span className="line-time num">{day && <small>{i.day(b.date, b.start, { day: 'numeric', month: 'short' })}</small>}{i.time(b.start)}</span>
      {b.cut ? <span className="mini-tile" style={{ background: tileOf(b.cut.art) }}><CutPic cut={b.cut} fade={b.cut.fade} /></span> : <span className="mini-tile" />}
      <span className="grow"><b><bdi>{b.name}</bdi></b><small>{i.names(b.items)}{owner && <>{t('comma')}{i.of(s.barbers.find(x => x.id === b.barberId))}</>}</small></span>
      {b.payment ? <span className="num">{i.money(b.payment.amount, s.settings.currency)}</span> : b.status === 'booked' && b.late ? <span className="status status-noshow num">{t('lateBadge', { n: b.late })}</span> : late ? <span className="status status-noshow">{t('late')}</span> : b.status === 'booked' && b.due && !b.deposit ? <span className="status">{t(b.saidPaid ? 'dueBadgeCheck' : 'dueBadge')}</span> : b.status !== 'booked' && <Status s={b.status} />}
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
