import { ArrowRightLeft, CalendarX2, ChevronLeft, ChevronRight, Coffee, Pause, Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import type { AffectedBooking, DateHours, DayHours, StaffBarber } from '../../shared/types.ts'
import { dayFor } from '../../shared/slots.ts'
import { spread } from '../../shared/special.ts'
import { addDays, closesAt, hhmm, minutes, weekday } from '../../shared/time.ts'
import { useI18n } from '../lib/i18n.tsx'
import { handoff } from '../lib/router.ts'
import { Button, Field, Segments, Select, Sheet, Toggle, useRun, useToast } from '../ui.tsx'
import { AddSheet } from './add-sheet.tsx'
import { Quiet } from './quiet.tsx'
import { Ramadan } from './ramadan.tsx'
import { useAct, useStaff } from './state.tsx'

type Then = 'keep' | 'cancel' | 'swap'
interface Answer { saved: boolean; affected?: AffectedBooking[]; left?: AffectedBooking[] }
/** Sends a change to working time. When people are booked in what it takes away, asks what should happen to them first, and only then saves. */
export function useAsk() {
  const i = useI18n(), { t } = i, { s, act } = useStaff(), run = useRun(), toast = useToast(), [ask, setAsk] = useState<{ list: AffectedBooking[]; go: (then: Then) => Promise<void> } | null>(null), [left, setLeft] = useState<AffectedBooking[]>([])
  const send = async (method: string, path: string, body: object, said: string, onDone?: () => void): Promise<boolean> => {
    const once = async (then?: Then) => {
      const r: Answer = await act(method, path, { ...body, then })
      if (!r.saved && r.affected) { setAsk({ list: r.affected, go: async x => { await once(x) } }); return false }
      setAsk(null); if (said) toast(said)
      if (r.left?.length) setLeft(r.left); else onDone?.()
      return true
    }
    return once()
  }
  const people = (list: AffectedBooking[]) => <ul className="rows affected" tabIndex={0}>{list.map(b => <li key={b.id}><span className="num">{i.day(b.date, b.start, { weekday: 'short', day: 'numeric', month: 'short' })} <bdi>{hhmm(b.start)}</bdi></span><b><bdi>{b.name}</bdi></b><small className="muted">{i.of(s.barbers.find(x => x.id === b.barberId))}</small></li>)}</ul>
  const pick = (then: Then) => run(() => ask!.go(then)), others = s.barbers.filter(b => b.active).length > 1
  const sheet = ask ? <Sheet title={t('affectedTitle', { n: ask.list.length })} onClose={() => setAsk(null)}><p>{t('affectedText')}</p>{people(ask.list)}
    <div className="choices">
      <button type="button" className="choice" disabled={run.busy} onClick={() => pick('keep')}><span className="grow"><b>{t('affKeep')}</b><small className="muted">{t('affKeepHint')}</small></span></button>
      {others && <button type="button" className="choice" disabled={run.busy} onClick={() => pick('swap')}><ArrowRightLeft size={20} /><span className="grow"><b>{t('affSwap')}</b><small className="muted">{t('affSwapHint')}</small></span></button>}
      <button type="button" className="choice" disabled={run.busy} onClick={() => pick('cancel')}><CalendarX2 size={20} /><span className="grow"><b className="bad">{t('affCancel')}</b><small className="muted">{t('affCancelHint')}</small></span></button>
    </div></Sheet>
    : left.length ? <Sheet title={t('affLeft', { n: left.length })} onClose={() => setLeft([])}><p>{t('affLeftText')}</p>{people(left)}<div className="row end"><Button onClick={() => setLeft([])}>{t('close')}</Button></div></Sheet> : null
  return { send, sheet, busy: run.busy }
}

const Time = ({ label, value, onChange }: { label: string; value: number; onChange: (m: number) => void }) => <input type="time" step={900} aria-label={label} value={hhmm(value)} onChange={e => e.target.value && onChange(minutes(e.target.value))} />
/** One day's times: open to close, and a break in the middle. */
function DayTimes({ h, name, onChange }: { h: DayHours; name: string; onChange: (v: Partial<DayHours>) => void }) {
  const { t } = useI18n(), mid = Math.round((h.open + h.close) / 2 / 30) * 30, inDay = (m: number) => m < h.open && m + 1440 <= h.close ? m + 1440 : m
  return <div className="day-times"><span className="row nowrap"><Time label={`${name} ${t('openFrom')}`} value={h.open} onChange={open => onChange({ open, close: closesAt(open, h.close % 1440) })} /><span aria-hidden="true">–</span><Time label={`${name} ${t('openTo')}`} value={h.close} onChange={close => onChange({ close: closesAt(h.open, close) })} /></span>{h.close > 1440 && <small className="muted" role="status">{t('closesNext', { t: hhmm(h.close) })}</small>}
    {h.rest ? <span className="row nowrap rest"><Coffee size={17} aria-hidden="true" /><Time label={`${name} ${t('breakFrom')}`} value={h.rest.start} onChange={start => onChange({ rest: { ...h.rest!, start: inDay(start) } })} /><span aria-hidden="true">–</span><Time label={`${name} ${t('breakTo')}`} value={h.rest.end} onChange={end => onChange({ rest: { ...h.rest!, end: inDay(end) } })} /><button type="button" className="icon-btn" aria-label={`${t('remove')}: ${name} ${t('breakWord')}`} onClick={() => onChange({ rest: null })}><X size={18} /></button></span>
      : <button type="button" className="text-btn add-rest" onClick={() => onChange({ rest: { start: Math.max(h.open, mid - 30), end: Math.min(h.close, mid) } })}>{t('addBreak')}</button>}</div>
}
export function Week({ value, shop, onChange }: { value: DayHours[]; shop?: boolean; onChange: (h: DayHours[]) => void }) {
  const i = useI18n(), { t } = i, set = (k: number, v: Partial<DayHours>) => onChange(value.map((h, n) => n === k ? { ...h, ...v } : h)), name = (k: number) => i.date(`2026-02-0${k + 1}`, { weekday: 'long' }), copy = () => { const from = value.find(h => !h.closed); if (from) onChange(value.map(h => h.closed ? h : { ...from })) }
  return <div className="week-form">{value.map((h, k) => <div key={k}><Toggle label={name(k)} on={!h.closed} onChange={v => set(k, { closed: !v })} />{h.closed ? <span className="muted">{t(shop ? 'closed' : 'dayOff')}</span> : <DayTimes h={h} name={name(k)} onChange={v => set(k, v)} />}</div>)}<button type="button" className="text-btn" onClick={copy}>{t('sameEveryDay')}</button></div>
}

/** The owner picks the whole shop or one chair; a barber sees their own. */
export function Hours() {
  const i = useI18n(), { t } = i, { s, owner } = useStaff(), [who, setWho] = useState(handoff.barberId ?? ''), me = owner ? s.barbers.find(b => b.id === who) : s.barbers.find(b => b.id === s.session.barberId)
  return <div className="stack hours-page">{owner && <div className="hours-who"><Select label={t('whoseHours')} value={who} onChange={setWho} options={[{ value: '', label: t('everyone') }, ...s.barbers.filter(b => b.active).map(b => ({ value: b.id, label: i.of(b) }))]} /></div>}
    {me && !owner && !me.ownsHours && <p className="notice">{t('hoursLocked')}</p>}
    <Editor key={me?.id ?? 'shop'} b={me ?? null} locked={!owner && !me?.ownsHours} /></div>
}

function Editor({ b, locked }: { b: StaffBarber | null; locked: boolean }) {
  const i = useI18n(), { t } = i, { s, owner } = useStaff(), ask = useAsk(), run = useRun(), act = useAct(), [off, setOff] = useState(false)
  const start = { hours: b ? b.hours : s.settings.hours, otherWeek: b?.otherWeek ?? null, otherFrom: b?.otherFrom ?? '' }, [f, setF] = useState(start), dirty = JSON.stringify(f) !== JSON.stringify(start)
  const who = b ? owner ? { barberId: b.id } : {} : { shop: true }, send = (body: object, said = t('saved')) => run(() => ask.send('PUT', 'staff/schedule', { ...who, ...body }, said))
  // The week the second set of hours starts from, so "this week" and "next week" mean what they say.
  const sunday = addDays(s.today, -weekday(s.today)), inOther = !!f.otherFrom && Math.floor((Date.parse(sunday) - Date.parse(addDays(f.otherFrom, -weekday(f.otherFrom)))) / 6048e5) % 2 === 0
  const blocks = s.blocks.filter(x => x.date >= s.today && !x.wedding && (b ? x.barberId === b.id || !x.barberId : !x.barberId)).sort((a, z) => (a.date + hhmm(a.start)).localeCompare(z.date + hhmm(z.start))), short = (d: string) => i.date(d, { weekday: 'short', day: 'numeric', month: 'short' })
  const ahead = blocks.filter((x, k) => !x.range || blocks.findIndex(y => y.range === x.range) === k).map(x => ({ ...x, last: x.range ? blocks.filter(y => y.range === x.range).at(-1)!.date : x.date }))
  return (
    <div className="hours-cols">
      {!locked && <section className="stack"><h2>{t('weekHours')}</h2>
        {b && <Toggle label={t('ownHours')} on={!!f.hours} onChange={v => setF({ ...f, hours: v ? s.settings.hours.map(h => ({ ...h })) : null, otherWeek: null, otherFrom: '' })} />}
        {f.hours ? <Week shop={!b} value={f.hours} onChange={hours => setF({ ...f, hours })} /> : <><p className="muted">{t('sameAsShop')}</p><dl className="hours">{s.settings.hours.map((h, k) => <div key={k}><dt>{i.date(`2026-02-0${k + 1}`, { weekday: 'long' })}</dt><dd className="num">{h.closed ? t('closed') : <bdi>{hhmm(h.open)}–{hhmm(h.close)}</bdi>}</dd></div>)}</dl></>}
        {b && f.hours && <><Toggle label={t('otherWeek')} on={!!f.otherWeek} onChange={v => setF({ ...f, otherWeek: v ? f.hours!.map(h => ({ ...h })) : null, otherFrom: v ? addDays(sunday, 7) : '' })} />
          {f.otherWeek && <><Select label={t('otherStarts')} value={inOther ? 'this' : 'next'} onChange={v => setF({ ...f, otherFrom: v === 'this' ? sunday : addDays(sunday, 7) })} options={[{ value: 'this', label: t('thisWeek') }, { value: 'next', label: t('nextWeek') }]} /><Week value={f.otherWeek} onChange={otherWeek => setF({ ...f, otherWeek })} /></>}</>}
        <div className="row"><Button busy={run.busy} disabled={!dirty} onClick={() => void send(b ? f : { hours: f.hours })}>{t('saveHours')}</Button>{dirty && <Button kind="quiet" onClick={() => setF(start)}>{t('undo')}</Button>}</div></section>}
      <div className="stack">
        {!locked && <Month b={b} onSave={dates => send({ dates })} busy={run.busy} />}
        {!b && owner && <Ramadan onSave={(dates, said) => send({ dates }, said)} busy={run.busy} />}
        {!b && owner && <Quiet key={JSON.stringify(s.settings.quiet ?? [])} />}
        {b && !locked && <section className="stack"><h2>{t('onlineBooking')}</h2><Toggle label={t('pauseMe')} on={b.paused} onChange={paused => void send({ paused })} />{b.paused && <p className="notice"><Pause size={16} aria-hidden="true" /> {t('pausedText')}</p>}<Select label={t('gapLabel')} hint={t('gapHint')} value={String(b.gap)} onChange={v => void send({ gap: Number(v) })} options={[...new Set([0, 5, 10, 15, 20, 30, b.gap])].sort((x, y) => x - y).map(n => ({ value: String(n), label: n ? t('min', { n }) : t('noGap') }))} /></section>}
        <section className="stack"><h2>{t('timeOff')}</h2>{ahead.length ? <ul className="rows">{ahead.map(x => <li key={x.id} className="line still"><span className="grow"><b>{short(x.date)}{x.last !== x.date && ` – ${short(x.last)}`}</b><small className="num">{x.end - x.start >= 1439 ? t('wholeDay') : <bdi dir="ltr">{hhmm(x.start)}–{hhmm(x.end)}</bdi>}{b && !x.barberId && <>{t('comma')}{t('everyone')}</>}{x.reason && <>{t('comma')}<bdi>{x.reason}</bdi></>}</small></span>{(owner || x.barberId) && <button type="button" className="icon-btn" aria-label={`${t('remove')}: ${short(x.date)}`} onClick={() => act('DELETE', 'staff/blocks/' + (x.range ?? x.id))}><Trash2 size={18} /></button>}</li>)}</ul> : <p className="empty">{t('noClosures')}</p>}<div><Button kind="line" onClick={() => setOff(true)}><Plus size={18} />{t('addTimeOff')}</Button></div></section>
      </div>
      {ask.sheet}{off && <AddSheet kind="block" at={undefined} barber={b?.id ?? ''} onClose={() => setOff(false)} />}
    </div>
  )
}

/** Five weeks to tap on. Every day shows whether the chair is open, and what makes it different from the usual week. */
function Month({ b, onSave, busy }: { b: StaffBarber | null; onSave: (dates: DateHours[]) => Promise<boolean>; busy: boolean }) {
  const i = useI18n(), { t } = i, { s } = useStaff(), [at, setAt] = useState(0), [day, setDay] = useState(''), dates = b ? b.dates : s.settings.dates
  // Five weeks from this one, not a calendar month: on the 29th a month is mostly days that are gone.
  const first = addDays(s.today, at * 35 - weekday(s.today)), days = Array.from({ length: 35 }, (_, k) => addDays(first, k)), short = (d: string) => i.date(d, { day: 'numeric', month: 'short' })
  const open = (d: string) => { if (b) return dayFor(s, b, d); const h = s.settings.dates.find(x => x.date === d) ?? s.settings.hours[weekday(d)]; return h.closed ? null : { start: h.open, end: h.close, rest: h.rest ?? null } }
  return (
    <section className="stack"><div className="row between"><h2>{t('singleDays')}</h2><div className="row nowrap month-turn"><button type="button" className="icon-btn" aria-label={t('back')} disabled={!at} onClick={() => setAt(at - 1)}><ChevronLeft className="flip" /></button><b role="status">{short(first)} – {short(days[34])}</b><button type="button" className="icon-btn" aria-label={t('next')} disabled={at >= 9} onClick={() => setAt(at + 1)}><ChevronRight className="flip" /></button></div></div>
      <p className="muted">{t('singleDaysHint')}</p>
      <div className="month">{Array.from({ length: 7 }, (_, k) => <span key={k} className="month-head" aria-hidden="true">{i.date(`2026-02-0${k + 1}`, { weekday: 'short' })}</span>)}
        {days.map(d => { const h = open(d), own = dates.some(x => x.date === d), away = s.blocks.some(x => x.date === d && x.end - x.start >= 1200 && (!x.barberId || x.barberId === b?.id)), n = s.bookings.filter(x => x.date === d && x.status === 'booked' && (!b || x.barberId === b.id)).length, isOff = !h || away; return (
          <button key={d} type="button" disabled={d < s.today} className={`${isOff ? 'off' : ''} ${own ? 'own' : ''} ${d === s.today ? 'is-today' : ''}`} onClick={() => setDay(d)} aria-label={`${i.date(d)}${t('comma')}${isOff ? t('dayOff') : `${hhmm(h!.start)}–${hhmm(h!.end)}`}${n ? t('comma') + t('nBookings', { n }) : ''}`}>
            <b className="num">{Number(d.slice(8))}</b>{n > 0 ? <em className="num">{n}</em> : <small className="num">{isOff ? t('offShort') : own ? hhmm(h!.start) : d.endsWith('-01') ? i.date(d, { month: 'short' }) : ''}</small>}</button>
        ) })}</div>
      {day && <DaySheet key={day} day={day} b={b} now={dates.find(x => x.date === day)} usual={open(day)} busy={busy} onClose={() => setDay('')} onSave={async (hours, to, only) => { if (await onSave(spread(dates, b ? b.hours : s.settings.hours, day, to, hours, only))) setDay('') }} />}
    </section>
  )
}
function DaySheet({ day, b, now, usual, busy, onClose, onSave }: { day: string; /** Nobody for the whole shop. */ b: StaffBarber | null; now?: DateHours; usual: { start: number; end: number; rest: DayHours['rest'] | null } | null; busy: boolean; onClose: () => void; onSave: (hours: DayHours | 'usual', to: string, only?: DateHours['only']) => void }) {
  const i = useI18n(), { t } = i, { s } = useStaff(), [to, setTo] = useState(day), [only, setOnly] = useState<'both' | 'bookings' | 'queue'>(now?.only ?? 'both'), last = to > day ? to : day
  const [mode, setMode] = useState<'usual' | 'off' | 'times'>(now ? now.closed ? 'off' : 'times' : 'usual'), [h, setH] = useState<DayHours>(now && !now.closed ? now : { open: usual?.start ?? 600, close: usual?.end ?? 1080, closed: false, rest: usual?.rest ?? null })
  const option = (k: typeof mode, label: string, hint?: string) => <button type="button" className="choice" aria-pressed={mode === k} onClick={() => setMode(k)}><span className="grow"><b>{label}</b>{hint && <small className="muted">{hint}</small>}</span></button>
  // A day that is closed every week has nobody to be for.
  const forWhom = !b && mode !== 'off' && (mode === 'times' || last > day || !s.settings.hours[weekday(day)].closed), stay = b || mode !== 'times' ? [] : s.barbers.filter(x => x.active && (x.hours || x.dates.some(d => d.date >= day && d.date <= last)))
  return <Sheet title={i.date(day)} onClose={onClose}><div className="choices">{option('usual', t('usualDay'), t('usualDayHint'))}{option('off', t('dayOff'), t('dayOffHint'))}{option('times', t('otherTimes'), t('otherTimesHint'))}</div>{mode === 'times' && <DayTimes h={h} name={i.date(day, { weekday: 'long' })} onChange={v => setH({ ...h, ...v })} />}
    {forWhom && <div className="stack who-for"><Segments label={t('whoFor')} value={only} onChange={setOnly} options={[{ value: 'both', label: t('forBoth') }, { value: 'bookings', label: t('bookOnly') }, { value: 'queue', label: t('walkOnly') }]} />{only !== 'both' && <p className="muted">{t(only === 'queue' ? 'walkOnlyHint' : 'bookOnlyHint')}</p>}</div>}
    {stay.length > 0 && <p className="notice">{t('ownStay', { n: stay.map(x => i.of(x)).join(t('comma')) })}</p>}
    <Field label={t('lastDay')} type="date" min={day} max={addDays(day, 59)} value={last} onChange={e => setTo(e.target.value)} hint={t('lastDayHint')} />
    <div className="row end"><Button busy={busy} onClick={() => onSave(mode === 'usual' ? 'usual' : mode === 'off' ? { open: 0, close: 0, closed: true, rest: null } : { open: h.open, close: h.close, closed: false, rest: h.rest }, last, forWhom && only !== 'both' ? only : undefined)}>{t('save')}</Button></div></Sheet>
}
