import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { addDays, weekday } from '../../shared/time.ts'
import { dayFor } from '../../shared/slots.ts'
import { useI18n } from '../lib/i18n.tsx'
import { Button, Confirm, Face } from '../ui.tsx'
import { AddSheet } from './add-sheet.tsx'
import { useStaff } from './state.tsx'

const HOUR = 84
export function Calendar() {
  const i = useI18n(), { t } = i, { s, owner, open, act, lookBack } = useStaff(), [date, setDate] = useState(s.today), [add, setAdd] = useState<{ date: string; start: number; barberId: string } | null>(null), [unblock, setUnblock] = useState(''), box = useRef<HTMLDivElement>(null)
  useEffect(() => { if (date < addDays(s.today, -7)) lookBack(addDays(date, -7)) }, [date])
  const team = s.barbers.filter(b => (owner || b.id === s.session.barberId) && (b.active || s.bookings.some(x => x.barberId === b.id && x.date === date))), list = s.bookings.filter(b => b.date === date && b.status !== 'cancelled'), blocks = s.blocks.filter(b => b.date === date)
  const day = s.settings.dates.find(d => d.date === date) ?? s.settings.hours[weekday(date)], open24 = team.map(b => dayFor(s, b, date)).filter(h => h !== null), first = Math.floor(Math.min(day.closed ? 540 : day.open, ...open24.map(h => h.start), ...list.map(b => b.start)) / 60), last = Math.ceil(Math.max(day.closed ? 1080 : day.close, ...open24.map(h => h.end), ...list.map(b => b.end)) / 60)
  const y = (m: number) => (m - first * 60) / 60 * HOUR, height = (last - first) * HOUR
  useEffect(() => { if (box.current) box.current.scrollTop = date === s.today ? Math.max(0, y(s.now) - 160) : 0 }, [date])
  const start = addDays(date, -weekday(date))
  return (
    <>
      <header className="desk-head"><h1>{i.date(date, { weekday: 'long', day: 'numeric', month: 'long' })}</h1><div className="row"><button type="button" className="icon-btn" aria-label={t('back')} onClick={() => setDate(addDays(date, -7))}><ChevronLeft className="flip" /></button><Button kind="line" small onClick={() => setDate(s.today)}>{t('today')}</Button><button type="button" className="icon-btn" aria-label={t('next')} onClick={() => setDate(addDays(date, 7))}><ChevronRight className="flip" /></button></div></header>
      <div className="week">{Array.from({ length: 7 }, (_, k) => addDays(start, k)).map(d => { const n = s.bookings.filter(b => b.date === d && b.status !== 'cancelled').length; return <button key={d} type="button" aria-pressed={d === date} className={d === s.today ? 'is-today' : ''} onClick={() => setDate(d)}><small>{i.date(d, { weekday: 'short' })}</small><b className="num">{Number(d.slice(8))}</b><small className="num">{n || (team.length && team.every(b => !dayFor(s, b, d)) ? t('closed') : '–')}</small></button> })}</div>
      <div className="cal" ref={box}>
        <div className="cal-heads" style={{ gridTemplateColumns: `56px repeat(${team.length}, minmax(150px, 1fr))` }}><span />{team.map(b => <span key={b.id}><Face name={i.of(b)} photo={b.photo} size={28} />{i.of(b)}</span>)}</div>
        <div className="cal-grid" style={{ height, gridTemplateColumns: `56px repeat(${team.length}, minmax(150px, 1fr))` }}>
          {date === s.today && s.now >= first * 60 && s.now <= last * 60 && <div className="cal-now" style={{ insetBlockStart: y(s.now) }}><span className="num">{i.time(s.now)}</span></div>}
          <div className="cal-hours">{Array.from({ length: last - first }, (_, k) => <span key={k} className="num" style={{ insetBlockStart: k * HOUR }}>{i.time((first + k) * 60)}</span>)}</div>
          {team.map(b => { const h = dayFor(s, b, date); return (
            <div key={b.id} className="cal-col" style={{ backgroundSize: `100% ${HOUR}px` }} onClick={e => { if (e.target !== e.currentTarget) return; const m = first * 60 + Math.floor((e.clientY - e.currentTarget.getBoundingClientRect().top) / HOUR * 60 / 15) * 15; setAdd({ date, start: m, barberId: b.id }) }}>
              {(h ? [[first * 60, h.start], ...(h.rest ? [[h.rest.start, h.rest.end]] : []), [h.end, last * 60]] : [[first * 60, last * 60]]).filter(([a, z]) => z > a).map(([a, z]) => <i key={a} className="cal-off" style={{ insetBlockStart: y(a), blockSize: y(z) - y(a) }} />)}
              {blocks.filter(x => !x.barberId || x.barberId === b.id).map(x => { const a = Math.max(x.start, first * 60), z = Math.min(x.end, last * 60); return z > a && <button key={x.id} type="button" className="cal-block" style={{ insetBlockStart: y(a), blockSize: y(z) - y(a) - 2 }} onClick={() => (owner || x.barberId) && setUnblock(x.id)}><bdi>{x.reason || t('blocked')}</bdi></button> })}
              {list.filter(x => x.barberId === b.id).map(x => <button key={x.id} type="button" className={`cal-item is-${x.status}`} style={{ insetBlockStart: y(x.start), blockSize: Math.max(24, y(x.end) - y(x.start) - 2) }} onClick={() => open(x)}><b><bdi>{x.name}</bdi></b><span className="num">{i.time(x.start)} {i.names(x.items)}</span></button>)}
            </div>
          ) })}
        </div>
      </div>
      {add && <AddSheet kind="booking" at={add} onClose={() => setAdd(null)} />}
      {unblock && <Confirm title={t('blockTime')} text={blocks.find(b => b.id === unblock)?.reason || t('blocked')} yes={t('remove')} no={t('close')} onClose={() => setUnblock('')} onYes={() => act('DELETE', 'staff/blocks/' + unblock)} />}
    </>
  )
}
