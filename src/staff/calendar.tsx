import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Booking } from '../../shared/types.ts'
import { addDays, weekday } from '../../shared/time.ts'
import { blocked, dayFor, overlaps } from '../../shared/slots.ts'
import { dropStart, follow, tick } from '../lib/drag.ts'
import { useI18n } from '../lib/i18n.tsx'
import { Button, Confirm, Face, Sheet, useToast } from '../ui.tsx'
import { AddSheet } from './add-sheet.tsx'
import { useAct, useStaff } from './state.tsx'

const HOUR = 84
/** A booking in the air: where it would land if let go now, and whether it fits there. */
interface Air { b: Booking; date: string; barberId: string; start: number; taken: boolean }
export function Calendar() {
  const i = useI18n(), { t } = i, { s, owner, open, act, lookBack } = useStaff(), [date, setDate] = useState(s.today), [add, setAdd] = useState<{ date: string; start: number; barberId: string } | null>(null), [unblock, setUnblock] = useState(''), box = useRef<HTMLDivElement>(null)
  useEffect(() => { if (date < addDays(s.today, -7)) lookBack(addDays(date, -7)) }, [date])
  const team = s.barbers.filter(b => (owner || b.id === s.session.barberId) && (b.active || s.bookings.some(x => x.barberId === b.id && x.date === date))), list = s.bookings.filter(b => b.date === date && b.status !== 'cancelled'), blocks = s.blocks.filter(b => b.date === date).map(blocked)
  const day = s.settings.dates.find(d => d.date === date) ?? s.settings.hours[weekday(date)], open24 = team.map(b => dayFor(s, b, date)).filter(h => h !== null), first = Math.floor(Math.min(day.closed ? 540 : day.open, ...open24.map(h => h.start), ...list.map(b => b.start)) / 60), last = Math.ceil(Math.max(day.closed ? 1080 : day.close, ...open24.map(h => h.end), ...list.map(b => b.end)) / 60)
  const y = (m: number) => (m - first * 60) / 60 * HOUR, height = (last - first) * HOUR
  useEffect(() => { if (box.current) box.current.scrollTop = date === s.today ? Math.max(0, y(s.now) - 160) : 0 }, [date])
  const start = addDays(date, -weekday(date))

  const [air, setAir] = useState<Air | null>(null), [ask, setAsk] = useState<Air | null>(null), toast = useToast(), flying = useRef(false), stop = useRef<() => void>(undefined)
  useEffect(() => () => stop.current?.(), [])
  // While a booking hangs from the finger, the page must not scroll under it.
  useEffect(() => { const el = box.current!, hold = (e: TouchEvent) => { if (flying.current) e.preventDefault() }; el.addEventListener('touchmove', hold, { passive: false }); return () => el.removeEventListener('touchmove', hold) }, [])
  const landing = (b: Booking, x: number, y: number): Air => {
    const day = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-day]')?.dataset.day, length = b.end - b.start
    let to = { date: day ?? date, barberId: b.barberId, start: b.start }
    if (!day) {
      const col = [...box.current!.querySelectorAll<HTMLElement>('.cal-col')].map(el => { const r = el.getBoundingClientRect(); return { el, r, far: Math.max(r.left - x, x - r.right, 0) } }).sort((a, z) => a.far - z.far)[0]
      to = { date, barberId: col.el.dataset.barber!, start: dropStart(first * 60 + (y - col.r.top) / HOUR * 60, length, { first: first * 60, last: last * 60, step: s.settings.slotMinutes }) }
    }
    const at = { start: to.start, end: to.start + length }
    return { b, ...to, taken: s.bookings.some(o => o.id !== b.id && o.date === to.date && o.barberId === to.barberId && o.status !== 'cancelled' && overlaps(o, at)) || s.blocks.some(o => o.date === to.date && (!o.barberId || o.barberId === to.barberId) && (!b.wedding || o.wedding !== b.wedding) && overlaps(blocked(o), at)) }
  }
  const grab = (e: React.PointerEvent<HTMLElement>, b: Booking) => {
    if (b.status !== 'booked' || e.button !== 0) return
    const touch = e.pointerType !== 'mouse', held = e.clientY - e.currentTarget.getBoundingClientRect().top
    let x = e.clientX, y = e.clientY, now: Air | null = null, frame = 0
    const show = () => { now = landing(b, x, y - held); if (document.elementFromPoint(x, y)?.closest('[data-day]')) now = landing(b, x, y); setAir(now) }
    // Near the top or bottom of the day, the day moves along.
    const roll = () => { const el = box.current!, r = el.getBoundingClientRect(), low = Math.min(r.bottom, innerHeight - (innerWidth > 860 ? 0 : 90)), by = y > r.top && y < Math.max(r.top, 0) + 90 ? -7 : y > low - 50 && y < low + 40 ? 7 : 0; if (by) { const was = el.scrollTop; el.scrollTop += by; if (el.scrollTop !== was) show() } frame = requestAnimationFrame(roll) }
    const lift = () => { flying.current = true; tick(18); show(); frame = requestAnimationFrame(roll) }
    const wait = touch ? setTimeout(lift, 320) : undefined
    const over = () => { clearTimeout(wait); cancelAnimationFrame(frame); setAir(null); setTimeout(() => { flying.current = false }, 60) }
    stop.current?.()
    const off = follow(e, {
      move: p => {
        x = p.clientX; y = p.clientY
        if (!flying.current) { const far = Math.hypot(x - e.clientX, y - e.clientY); if (touch) { if (far > 10) { off(); over() } return } if (far < 6) return; lift() }
        show()
      },
      end: p => {
        over()
        if (!p || !now || (now.date === b.date && now.barberId === b.barberId && now.start === b.start)) return
        if (now.taken) toast(t('e_taken'), true); else setAsk(now)
      },
    })
    stop.current = () => { off(); over() }
  }
  return (
    <>
      <header className="desk-head"><h1>{i.date(date, { weekday: 'long', day: 'numeric', month: 'long' })}</h1><div className="row"><button type="button" className="icon-btn" aria-label={t('back')} onClick={() => setDate(addDays(date, -7))}><ChevronLeft className="flip" /></button><Button kind="line" small onClick={() => setDate(s.today)}>{t('today')}</Button><button type="button" className="icon-btn" aria-label={t('next')} onClick={() => setDate(addDays(date, 7))}><ChevronRight className="flip" /></button></div></header>
      <div className="week">{Array.from({ length: 7 }, (_, k) => addDays(start, k)).map(d => { const n = s.bookings.filter(b => b.date === d && b.status !== 'cancelled').length; return <button key={d} type="button" data-day={d} aria-pressed={d === date} className={`${d === s.today ? 'is-today' : ''}${air && air.date === d && d !== date ? air.taken ? ' drop bad' : ' drop' : ''}`} onClick={() => setDate(d)}><small>{i.date(d, { weekday: 'short' })}</small><b className="num">{Number(d.slice(8))}</b><small className="num">{n || (team.length && team.every(b => !dayFor(s, b, d)) ? t('closed') : '–')}</small></button> })}</div>
      {list.some(b => b.status === 'booked') && <p className="muted cal-hint">{t('dragHint')}</p>}
      <div className={air ? 'cal flying' : 'cal'} ref={box} onClickCapture={e => { if (flying.current) { e.stopPropagation(); e.preventDefault() } }} onContextMenu={e => { if (flying.current) e.preventDefault() }}>
        <div className="cal-heads" style={{ gridTemplateColumns: `56px repeat(${team.length}, minmax(150px, 1fr))` }}><span />{team.map(b => <span key={b.id}><Face name={i.of(b)} photo={b.photo} size={28} />{i.of(b)}</span>)}</div>
        <div className="cal-grid" style={{ height, gridTemplateColumns: `56px repeat(${team.length}, minmax(150px, 1fr))` }}>
          {date === s.today && s.now >= first * 60 && s.now <= last * 60 && <div className="cal-now" style={{ insetBlockStart: y(s.now) }}><span className="num">{i.time(s.now)}</span></div>}
          <div className="cal-hours">{Array.from({ length: last - first }, (_, k) => <span key={k} className="num" style={{ insetBlockStart: k * HOUR }}>{i.time((first + k) * 60)}</span>)}</div>
          {team.map(b => { const h = dayFor(s, b, date); return (
            <div key={b.id} className="cal-col" data-barber={b.id} style={{ backgroundSize: `100% ${HOUR}px` }} onClick={e => { if (e.target !== e.currentTarget) return; const m = first * 60 + Math.floor((e.clientY - e.currentTarget.getBoundingClientRect().top) / HOUR * 60 / 15) * 15; setAdd({ date, start: m, barberId: b.id }) }}>
              {(h ? [[first * 60, h.start], ...(h.rest ? [[h.rest.start, h.rest.end]] : []), [h.end, last * 60]] : [[first * 60, last * 60]]).filter(([a, z]) => z > a).map(([a, z]) => <i key={a} className="cal-off" style={{ insetBlockStart: y(a), blockSize: y(z) - y(a) }} />)}
              {blocks.filter(x => !x.barberId || x.barberId === b.id).map(x => { const a = Math.max(x.start, first * 60), z = Math.min(x.end, last * 60); return z > a && <button key={x.id} type="button" className="cal-block" style={{ insetBlockStart: y(a), blockSize: y(z) - y(a) - 2 }} onClick={() => (owner || x.barberId) && setUnblock(x.id)}><bdi>{x.reason || t('blocked')}</bdi></button> })}
              {list.filter(x => x.barberId === b.id).map(x => <button key={x.id} type="button" className={`cal-item is-${x.status}${air?.b.id === x.id ? ' lifted' : ''}`} onPointerDown={e => grab(e, x)} style={{ insetBlockStart: y(x.start), blockSize: Math.max(24, y(x.end) - y(x.start) - 2) }} onClick={() => open(x)}><b><bdi>{x.name}</bdi></b><span className="num">{i.time(x.start)} {i.names(x.items)}</span></button>)}
              {air && air.date === date && air.barberId === b.id && <div className={air.taken ? 'cal-ghost bad' : 'cal-ghost'} style={{ insetBlockStart: y(air.start), blockSize: Math.max(24, (air.b.end - air.b.start) / 60 * HOUR - 2) }}><b className="num">{i.time(air.start)}</b><span><bdi>{air.b.name}</bdi></span></div>}
            </div>
          ) })}
        </div>
      </div>
      {add && <AddSheet kind="booking" at={add} onClose={() => setAdd(null)} />}
      {ask && <MoveAsk to={ask} onClose={() => setAsk(null)} />}
      {unblock && <Confirm title={t('blockTime')} text={blocks.find(b => b.id === unblock)?.reason || t('blocked')} yes={t('remove')} no={t('close')} onClose={() => setUnblock('')} onYes={() => act('DELETE', 'staff/blocks/' + unblock)} />}
    </>
  )
}

/** Nothing moves until this is answered: the customer hears about it. */
function MoveAsk({ to, onClose }: { to: Air; onClose: () => void }) {
  const i = useI18n(), { t } = i, { s } = useStaff(), act = useAct(), { b } = to, end = to.start + b.end - b.start, chair = s.barbers.find(x => x.id === to.barberId), day = chair && dayFor(s, chair, to.date), late = !day || to.start < day.start || end > day.end || (day.rest && overlaps(day.rest, { start: to.start, end }))
  const line = (date: string, start: number, barberId: string) => <>{i.day(date, start, { weekday: 'short', day: 'numeric', month: 'short' })}{t('comma')}<bdi className="num" dir="ltr">{i.time(start)}</bdi>{t('comma')}{i.of(s.barbers.find(x => x.id === barberId))}</>
  return <Sheet title={t('moveAsk')} onClose={onClose}><p><b><bdi>{b.name}</bdi></b></p><dl className="move-lines"><dt>{t('from')}</dt><dd className="muted">{line(b.date, b.start, b.barberId)}</dd><dt>{t('to')}</dt><dd><b>{line(to.date, to.start, to.barberId)}</b></dd></dl>
    {late && <p className="notice">{t('outsideTime')}</p>}{b.customerId && <p className="muted">{t(s.smsOn ? 'moveTold' : 'moveTell')}</p>}
    <div className="row end"><Button kind="line" onClick={onClose}>{t('cancel')}</Button><Button busy={act.busy} onClick={() => act('POST', 'staff/bookings/' + b.id, { action: 'move', date: to.date, start: to.start, barberId: to.barberId }, t('moved')).then(ok => { if (ok) onClose() })}>{t('move')}</Button></div></Sheet>
}
