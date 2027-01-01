import { useState } from 'react'
import { onWall } from '../../shared/cuts.ts'
import { quietOff } from '../../shared/quiet.ts'
import { closesAt, hhmm, LATEST, minutes } from '../../shared/time.ts'
import { NightNote, useWorkMinute } from './night.tsx'
import { useI18n } from '../lib/i18n.tsx'
import { Area, Button, Field, Select, Sheet, Toggle, useRun, useToast } from '../ui.tsx'
import { useAsk } from './hours.tsx'
import { useStaff } from './state.tsx'

export type AddKind = 'booking' | 'queue' | 'block'
export function AddSheet({ kind, onClose, at, barber }: { kind: AddKind; onClose: () => void; /** Whose time off it starts with. */ barber?: string; at?: { date: string; start: number; barberId: string } }) {
  const i = useI18n(), { t } = i, { s, owner, act } = useStaff(), run = useRun(), toast = useToast(), ask = useAsk(), team = s.barbers.filter(b => b.active), step = s.settings.slotMinutes, cuts = onWall(s.styles, s.services)
  const [mode, setMode] = useState(kind), [name, setName] = useState(''), [phone, setPhone] = useState(''), [note, setNote] = useState(''), [ids, setIds] = useState<string[]>([]), [notify, setNotify] = useState(false), [styleId, setStyle] = useState(''), [weeks, setWeeks] = useState('0'), [times, setTimes] = useState('8')
  const first = { date: at?.date ?? s.today, start: at?.start ?? Math.min(s.now < 1440 ? 1425 : LATEST - 5, Math.ceil(s.now / step) * step) }
  const [date, setDate] = useState(first.date), [time, setTime] = useState(hhmm(first.start)), [end, setEnd] = useState(hhmm(first.start + 60)), [whole, setWhole] = useState(false), [until, setUntil] = useState(at?.date ?? s.today)
  const [barberId, setBarber] = useState(owner ? at?.barberId ?? barber ?? (kind === 'booking' ? team[0]?.id ?? '' : kind === 'queue' ? 'any' : '') : s.session.barberId)
  const start = useWorkMinute()(date, barberId, time, first)
  const matches = name.length > 1 || phone.length > 3 ? s.customers.filter(c => (name.length > 1 && c.name.toLowerCase().includes(name.toLowerCase())) || (phone.length > 3 && c.phone.replace(/\D/g, '').includes(phone.replace(/\D/g, '')))).filter(c => c.name !== name || c.phone !== phone).slice(0, 4) : []
  const submit = () => run(async () => {
    if (mode === 'block') {
      const body = { ask: true, date, until: until > date ? until : date, barberId, start: whole ? 0 : start, end: whole ? 1440 : closesAt(start, start >= 1440 ? minutes(end) + 1440 : minutes(end)), reason: note }
      if (!await ask.send('POST', 'staff/blocks', body, t('blocked'), onClose)) return
    } else if (mode === 'queue') await act('POST', 'staff/queue', { name, phone, serviceIds: ids, barberId: barberId || 'any', lang: i.lang }, t('added'))
    else {
      const r = await act('POST', 'staff/bookings', { name, phone, serviceIds: ids, styleId, barberId, date, start, note, notify, lang: i.lang, ...(Number(weeks) ? { repeat: { weeks: Number(weeks), times: Number(times) } } : {}) }, t('added'))
      if (r.skipped?.length) toast(t('skippedDates', { d: r.skipped.map((d: string) => i.date(d, { day: 'numeric', month: 'short' })).join(t('comma')) }), true)
    }
    onClose()
  })
  const point = (id: string) => { const was = s.styles.find(x => x.id === styleId)?.serviceId, to = s.styles.find(x => x.id === id)?.serviceId; setStyle(id); setIds(l => [...(to ? [to] : []), ...l.filter(x => x !== was && x !== to)]) }
  const who = owner ? <Select label={t('barber')} value={barberId} onChange={setBarber} options={[...(mode === 'block' ? [{ value: '', label: t('everyone') }] : mode === 'queue' ? [{ value: 'any', label: t('anyone') }] : []), ...team.map(b => ({ value: b.id, label: i.of(b) }))]} /> : null
  return (
    <Sheet title={t(mode === 'booking' ? 'addBooking' : mode === 'queue' ? 'addWalkin' : 'blockTime')} onClose={onClose}>
      <form className="stack" onSubmit={e => { e.preventDefault(); void submit() }}>
        {at && <div className="row"><Button small kind={mode === 'booking' ? 'main' : 'line'} onClick={() => setMode('booking')}>{t('addBooking')}</Button><Button small kind={mode === 'block' ? 'main' : 'line'} onClick={() => setMode('block')}>{t('blockTime')}</Button></div>}
        {mode !== 'block' && <><div className="grid2"><Field label={t('name')} value={name} onChange={e => setName(e.target.value)} dir="auto" autoComplete="off" /><Field label={t('phone')} value={phone} onChange={e => setPhone(e.target.value)} type="tel" dir="ltr" autoComplete="off" hint={t('optional')} /></div>
          {matches.length > 0 && <div className="row chips">{matches.map(c => <Button key={c.id} small kind="line" onClick={() => { setName(c.name); setPhone(c.phone) }}><bdi>{c.name}</bdi></Button>)}</div>}
          {mode === 'booking' && cuts.length > 0 && <Select label={t('cutWanted')} value={styleId} onChange={point} options={[{ value: '', label: '–' }, ...cuts.map((x, k) => ({ value: x.id, label: `${k + 1}. ${i.of(x)}` }))]} />}
          <fieldset><legend>{t('tabServices')}</legend><div className="row chips">{s.services.filter(x => x.active).map(x => <button key={x.id} type="button" className="chip" aria-pressed={ids.includes(x.id)} onClick={() => setIds(l => l.includes(x.id) ? l.filter(y => y !== x.id) : [...l, x.id])}>{i.of(x)}</button>)}</div></fieldset></>}
        {who}
        {mode !== 'queue' && <div className="grid2"><Field label={t('date')} type="date" value={date} onChange={e => setDate(e.target.value)} required />{mode === 'booking' && <Field label={t('time')} type="time" step={300} value={time} onChange={e => setTime(e.target.value)} required />}{mode === 'block' && <Field label={t('lastDay')} type="date" min={date} value={until > date ? until : date} onChange={e => setUntil(e.target.value)} required />}</div>}
        {mode === 'booking' && <NightNote date={date} start={start} />}
        {mode === 'booking' && quietOff(s.settings, date, start) > 0 && <p className="note" role="status">{t('quiet')}{t('comma')}{t('percentOff', { n: quietOff(s.settings, date, start) })}</p>}
        {mode === 'booking' && <div className="grid2"><Select label={t('repeat')} value={weeks} onChange={setWeeks} options={[{ value: '0', label: t('once') }, { value: '1', label: t('everyWeek') }, ...[2, 3, 4, 5, 6].map(n => ({ value: String(n), label: t('everyWeeks', { n }) }))]} />{weeks !== '0' && <Field label={t('howMany')} type="number" min={2} max={26} dir="ltr" value={times} onChange={e => setTimes(e.target.value)} />}</div>}
        {mode === 'block' && <><Toggle label={t('wholeDay')} on={whole} onChange={setWhole} />{!whole && <div className="grid2"><Field label={t('from')} type="time" step={300} value={time} onChange={e => setTime(e.target.value)} required /><Field label={t('to')} type="time" step={300} value={end} onChange={e => setEnd(e.target.value)} required /></div>}{!whole && <NightNote date={date} start={start} />}<Field label={t('reason')} hint={t('optional')} value={note} onChange={e => setNote(e.target.value)} maxLength={60} dir="auto" /></>}
        {mode === 'booking' && <><Area label={t('note')} hint={t('optional')} rows={2} value={note} onChange={setNote} max={200} auto />{s.smsOn && phone && <Toggle label={t('sendConfirm')} on={notify} onChange={setNotify} />}</>}
        <div className="row end"><Button kind="line" onClick={onClose}>{t('cancel')}</Button><Button type="submit" busy={run.busy} disabled={mode !== 'block' && (!name.trim() || !ids.length)}>{t(mode === 'block' ? 'blockTime' : 'add')}</Button></div>
      </form>
      {ask.sheet}
    </Sheet>
  )
}
