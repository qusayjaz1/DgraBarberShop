import { MoonStar } from 'lucide-react'
import { useState } from 'react'
import type { DateHours } from '../../shared/types.ts'
import { AFTER, BEFORE, nextRamadan, placeOf, planOf, ramadanDates, type RamadanPlan } from '../../shared/ramadan.ts'
import { addDays, closesAt, daysBetween, hhmm, minutes } from '../../shared/time.ts'
import { useI18n } from '../lib/i18n.tsx'
import { Button, Confirm, Field, Select, Sheet, Toggle } from '../ui.tsx'
import { useStaff } from './state.tsx'

type Save = (dates: DateHours[], said: string) => Promise<unknown>
/** The whole month in one go. It shows itself when Ramadan is near, and stays while there is a plan. */
export function Ramadan({ onSave, busy }: { onSave: Save; busy: boolean }) {
  const i = useI18n(), { t } = i, { s } = useStaff(), [open, setOpen] = useState(false), [gone, setGone] = useState(false), next = nextRamadan(s.today), days = s.settings.dates.filter(d => d.iftar !== undefined && d.date >= s.today), plan = planOf(days)
  if (!plan && (!next || daysBetween(s.today, next.from) > 90)) return null
  const short = (d: string) => i.date(d, { weekday: 'short', day: 'numeric', month: 'short' })
  return (
    <section className="stack"><h2>{t('ramadanHours')}</h2>
      {plan ? <div className="panel stack"><p className="row nowrap"><MoonStar size={22} aria-hidden="true" /><span><b>{short(plan.from)} – {short(plan.to)}</b><br /><span className="num"><bdi dir="ltr">{hhmm(plan.open)}–{hhmm(plan.close)}</bdi></span></span></p><Iftar days={days} />
        <div className="row"><Button kind="line" onClick={() => setOpen(true)}>{t('ramadanEdit')}</Button><Button kind="quiet" onClick={() => setGone(true)}>{t('remove')}</Button></div></div>
        : <><p className="muted">{t('ramadanSoon', { d: i.date(next!.from) })}</p><div><Button onClick={() => setOpen(true)}><MoonStar size={18} />{t('ramadanSet')}</Button></div></>}
      {open && <PlanSheet start={plan ?? { from: next!.from < s.today ? s.today : next!.from, to: next!.to, open: 720, close: 1500, before: 15, after: 45, all: true }} busy={busy} onClose={() => setOpen(false)} onSave={async dates => { if (await onSave(dates, t('ramadanDone'))) setOpen(false) }} />}
      {gone && <Confirm title={t('ramadanGone')} text={t('ramadanGoneText')} yes={t('remove')} no={t('back')} onYes={async () => { await onSave(s.settings.dates.filter(d => d.iftar === undefined), t('ramadanGoneDone')) }} onClose={() => setGone(false)} />}
    </section>
  )
}

/** The first and the last break, so the owner sees that it moves with the sun. */
function Iftar({ days }: { days: DateHours[] }) {
  const i = useI18n(), { t } = i, ends = days.length > 1 ? [days[0], days.at(-1)!] : days
  return <ul className="iftar">{ends.map(d => <li key={d.date}><b>{i.date(d.date, { day: 'numeric', month: 'short' })}</b><span>{t('iftarIs', { t: i.time(d.iftar!) })}</span><span className="muted">{d.rest ? <>{t('iftarBreak')} <bdi dir="ltr" className="num">{hhmm(d.rest.start)}–{hhmm(d.rest.end)}</bdi></> : t('iftarNone')}</span></li>)}</ul>
}

function PlanSheet({ start, busy, onClose, onSave }: { start: RamadanPlan; busy: boolean; onClose: () => void; onSave: (dates: DateHours[]) => void }) {
  const i = useI18n(), { t } = i, { s } = useStaff(), [p, setP] = useState(start), set = (v: Partial<RamadanPlan>) => setP(x => ({ ...x, ...v }))
  const place = placeOf(s.settings), good = p.from >= s.today && p.to >= p.from && daysBetween(p.from, p.to) <= 31, dates = good ? ramadanDates(s.settings, p) : [], days = dates.filter(d => d.iftar !== undefined), own = s.barbers.filter(b => b.active && b.hours)
  return <Sheet title={t('ramadanHours')} onClose={onClose}>
    {!place ? <p className="notice">{t('ramadanSpot', { x: t('tabSettings') })}</p> : <div className="stack">
      <div className="quiet-times"><Field label={t('firstDay')} type="date" min={s.today} value={p.from} onChange={e => e.target.value && set({ from: e.target.value })} /><Field label={t('lastDay')} type="date" min={p.from} max={addDays(p.from, 31)} value={p.to} onChange={e => e.target.value && set({ to: e.target.value })} /></div>
      <p className="muted">{t('ramadanMoon')}</p>
      <div className="quiet-times"><Field label={t('openFrom')} type="time" step={900} value={hhmm(p.open)} onChange={e => { if (e.target.value) { const open = minutes(e.target.value); set({ open, close: closesAt(open, p.close % 1440) }) } }} /><Field label={t('openTo')} type="time" step={900} value={hhmm(p.close)} onChange={e => e.target.value && set({ close: closesAt(p.open, minutes(e.target.value)) })} /></div>
      {p.close > 1440 && <p className="muted" role="status">{t('closesNext', { t: hhmm(p.close) })}</p>}
      <div className="quiet-times"><Select label={t('iftarBefore')} value={String(p.before)} onChange={v => set({ before: Number(v) })} options={BEFORE.map(n => ({ value: String(n), label: n ? t('min', { n }) : t('iftarAt') }))} /><Select label={t('iftarAfter')} value={String(p.after)} onChange={v => set({ after: Number(v) })} options={AFTER.map(n => ({ value: String(n), label: t('min', { n }) }))} /></div>
      {own.length > 0 && <><Toggle label={t('ramadanAll')} on={p.all} onChange={all => set({ all })} /><p className="muted">{own.map((b, k) => <span key={b.id}>{k > 0 && t('comma')}<bdi>{i.of(b)}</bdi></span>)}</p></>}
      {days.length > 0 ? <div className="panel stack"><Iftar days={days} /><p className="muted">{t('ramadanStay')}</p></div> : <p className="notice" role="status">{t('ramadanDates')}</p>}
    </div>}
    <div className="row end"><Button busy={busy} disabled={!days.length || p.close <= p.open} onClick={() => onSave(dates)}>{t('save')}</Button></div></Sheet>
}
