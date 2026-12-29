import { useState } from 'react'
import { hhmm, minutes } from '../../shared/time.ts'
import { useI18n } from '../lib/i18n.tsx'
import { Area, Button, Field, Select, Sheet, Toggle, useRun, useToast } from '../ui.tsx'
import { useStaff } from './state.tsx'

export type AddKind = 'booking' | 'queue' | 'block'
export function AddSheet({ kind, onClose, at }: { kind: AddKind; onClose: () => void; at?: { date: string; start: number; barberId: string } }) {
  const i = useI18n(), { t } = i, { s, owner, act } = useStaff(), run = useRun(), toast = useToast(), team = s.barbers.filter(b => b.active), step = s.settings.slotMinutes
  const [mode, setMode] = useState(kind), [name, setName] = useState(''), [phone, setPhone] = useState(''), [note, setNote] = useState(''), [ids, setIds] = useState<string[]>([]), [notify, setNotify] = useState(false)
  const [date, setDate] = useState(at?.date ?? s.today), [time, setTime] = useState(hhmm(Math.min(1425, at?.start ?? Math.ceil(s.now / step) * step))), [end, setEnd] = useState(hhmm(Math.min(1439, (at?.start ?? Math.ceil(s.now / step) * step) + 60))), [whole, setWhole] = useState(false)
  const [barberId, setBarber] = useState(owner ? at?.barberId ?? (kind === 'booking' ? team[0]?.id ?? '' : kind === 'queue' ? 'any' : '') : s.session.barberId)
  const matches = name.length > 1 || phone.length > 3 ? s.customers.filter(c => (name.length > 1 && c.name.toLowerCase().includes(name.toLowerCase())) || (phone.length > 3 && c.phone.replace(/\D/g, '').includes(phone.replace(/\D/g, '')))).filter(c => c.name !== name || c.phone !== phone).slice(0, 4) : []
  const submit = () => run(async () => {
    if (mode === 'block') {
      const r = await act('POST', 'staff/blocks', { date, barberId, start: whole ? 0 : minutes(time), end: whole ? 1440 : minutes(end), reason: note }, t('blocked'))
      if (r.affected) toast(t('blockAffects', { n: r.affected }), true)
    } else if (mode === 'queue') await act('POST', 'staff/queue', { name, phone, serviceIds: ids, barberId: barberId || 'any', lang: i.lang }, t('added'))
    else await act('POST', 'staff/bookings', { name, phone, serviceIds: ids, barberId, date, start: minutes(time), note, notify, lang: i.lang }, t('added'))
    onClose()
  })
  const who = owner ? <Select label={t('barber')} value={barberId} onChange={setBarber} options={[...(mode === 'block' ? [{ value: '', label: t('everyone') }] : mode === 'queue' ? [{ value: 'any', label: t('anyone') }] : []), ...team.map(b => ({ value: b.id, label: i.of(b) }))]} /> : null
  return (
    <Sheet title={t(mode === 'booking' ? 'addBooking' : mode === 'queue' ? 'addWalkin' : 'blockTime')} onClose={onClose}>
      <form className="stack" onSubmit={e => { e.preventDefault(); void submit() }}>
        {at && <div className="row"><Button small kind={mode === 'booking' ? 'main' : 'line'} onClick={() => setMode('booking')}>{t('addBooking')}</Button><Button small kind={mode === 'block' ? 'main' : 'line'} onClick={() => setMode('block')}>{t('blockTime')}</Button></div>}
        {mode !== 'block' && <><div className="grid2"><Field label={t('name')} value={name} onChange={e => setName(e.target.value)} dir="auto" autoComplete="off" /><Field label={t('phone')} value={phone} onChange={e => setPhone(e.target.value)} type="tel" dir="ltr" autoComplete="off" hint={t('optional')} /></div>
          {matches.length > 0 && <div className="row chips">{matches.map(c => <Button key={c.id} small kind="line" onClick={() => { setName(c.name); setPhone(c.phone) }}><bdi>{c.name}</bdi></Button>)}</div>}
          <fieldset><legend>{t('tabServices')}</legend><div className="row chips">{s.services.filter(x => x.active).map(x => <button key={x.id} type="button" className="chip" aria-pressed={ids.includes(x.id)} onClick={() => setIds(l => l.includes(x.id) ? l.filter(y => y !== x.id) : [...l, x.id])}>{i.of(x)}</button>)}</div></fieldset></>}
        {who}
        {mode !== 'queue' && <div className="grid2"><Field label={t('date')} type="date" value={date} onChange={e => setDate(e.target.value)} required />{mode === 'booking' && <Field label={t('time')} type="time" step={300} value={time} onChange={e => setTime(e.target.value)} required />}</div>}
        {mode === 'block' && <><Toggle label={t('wholeDay')} on={whole} onChange={setWhole} />{!whole && <div className="grid2"><Field label={t('from')} type="time" step={300} value={time} onChange={e => setTime(e.target.value)} required /><Field label={t('to')} type="time" step={300} value={end} onChange={e => setEnd(e.target.value)} required /></div>}<Field label={t('reason')} hint={t('optional')} value={note} onChange={e => setNote(e.target.value)} maxLength={60} dir="auto" /></>}
        {mode === 'booking' && <><Area label={t('note')} hint={t('optional')} rows={2} value={note} onChange={setNote} max={200} auto />{s.smsOn && phone && <Toggle label={t('sendConfirm')} on={notify} onChange={setNotify} />}</>}
        <div className="row end"><Button kind="line" onClick={onClose}>{t('cancel')}</Button><Button type="submit" busy={run.busy} disabled={mode !== 'block' && (!name.trim() || !ids.length)}>{t(mode === 'block' ? 'blockTime' : 'add')}</Button></div>
      </form>
    </Sheet>
  )
}
