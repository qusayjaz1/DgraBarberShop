import { MessageCircle } from 'lucide-react'
import { useState } from 'react'
import type { Wedding } from '../../shared/types.ts'
import { addDays, hhmm, minutes, normalizePhone } from '../../shared/time.ts'
import { useI18n } from '../lib/i18n.tsx'
import { go } from '../lib/router.ts'
import { WeddingStatus } from '../customer/weddings.tsx'
import { Area, Button, Confirm, Field, Segments, Sheet, Toggle, useRun } from '../ui.tsx'
import { useStaff, whatsappLink } from './state.tsx'

export function StaffWeddings() {
  const i = useI18n(), { t } = i, { s, owner } = useStaff(), [show, setShow] = useState<'open' | 'accepted' | 'past'>('open'), [edit, setEdit] = useState('')
  const groups = { open: s.weddings.filter(w => (w.status === 'new' || w.status === 'offered') && w.date >= s.today), accepted: s.weddings.filter(w => w.status === 'accepted' && w.date >= s.today), past: s.weddings.filter(w => w.status === 'declined' || w.status === 'cancelled' || w.date < s.today) }, list = [...groups[show]].sort((a, b) => a.date.localeCompare(b.date)), w = s.weddings.find(x => x.id === edit)
  return (
    <>
      <header className="desk-head"><h1>{t('weddings')}</h1>{owner && <Button kind="line" onClick={() => go('staff-shop', { code: 'tabPackages' })}>{t('tabPackages')}</Button>}</header>
      {owner && !s.packages.some(p => p.active) && <p className="notice">{t('noPackages')}</p>}
      <Segments label={t('weddings')} value={show} onChange={setShow} options={[{ value: 'open', label: `${t('toAnswer')} (${groups.open.length})` }, { value: 'accepted', label: `${t('w_accepted')} (${groups.accepted.length})` }, { value: 'past', label: t('pastOnes') }]} />
      {list.length ? <ul className="rows">{list.map(x => <li key={x.id}><button type="button" className="line" onClick={() => setEdit(x.id)}><span className="wed-date"><b className="num">{Number(x.date.slice(8))}</b><small>{i.date(x.date, { month: 'short' })}</small></span><span className="grow"><b><bdi>{x.name}</bdi></b><small>{[i.of(x.pack), t('nPeople', { n: x.people }), t(x.place === 'away' ? 'atHome' : 'atShop')].join(t('comma'))}</small></span><span className="num">{i.money(x.offer?.price ?? x.estimate, s.settings.currency)}</span>{x.status === 'new' ? <span className="status status-groom">{t('toAnswer')}</span> : <WeddingStatus s={x.status} />}</button></li>)}</ul> : <p className="empty">{t(show === 'open' ? 'noRequests' : 'nothingHere')}</p>}
      {w && <Request key={w.id + w.status} w={w} onClose={() => setEdit('')} />}
    </>
  )
}

function Request({ w, onClose }: { w: Wedding; onClose: () => void }) {
  const i = useI18n(), { t } = i, { s, owner, act, open } = useStaff(), run = useRun(), o = w.offer, team = s.barbers.filter(b => b.active && b.weddings), waiting = w.status === 'new' || w.status === 'offered', first = owner ? w.barberId !== 'any' ? w.barberId : team[0]?.id ?? s.barbers[0]?.id : s.session.barberId
  const [f, setF] = useState({ price: String(o?.price ?? w.estimate), deposit: String(o?.deposit ?? s.packages.find(p => p.id === w.packageId)?.deposit ?? 0), start: hhmm(o?.start ?? Math.max(0, w.ready - w.minutes)), end: hhmm(o?.end ?? w.ready), note: o?.note ?? '' }), [ids, setIds] = useState(o?.barberIds ?? [first]), [trial, setTrial] = useState(o ? !!o.trial : w.trial), [tDate, setTDate] = useState(o?.trial?.date ?? (addDays(w.date, -4) > s.today ? addDays(w.date, -4) : s.today)), [tTime, setTTime] = useState(hhmm(o?.trial?.start ?? 1020)), [sure, setSure] = useState(false)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }), phone = normalizePhone(w.phone, s.settings.countryCode), booking = s.bookings.find(b => b.wedding === w.id), busy = s.bookings.filter(b => b.date === w.date && ids.includes(b.barberId) && b.status === 'booked' && b.wedding !== w.id && b.start < minutes(f.end) && b.end > minutes(f.start))
  return (
    <Sheet wide title={w.name} onClose={onClose}>
      <div className="row between"><p><b>{i.date(w.date)}</b><br />{t('readyBy')} <bdi className="num">{hhmm(w.ready)}</bdi></p>{w.status !== 'new' && <WeddingStatus s={w.status} />}</div>
      <dl className="offer"><div><dt>{t('package')}</dt><dd>{i.of(w.pack)}</dd></div><div><dt>{t('people')}</dt><dd className="num">{t('nPeople', { n: w.people })}{t('comma')}{t('min', { n: w.minutes })}</dd></div><div><dt>{t('where')}</dt><dd>{t(w.place === 'away' ? 'atHome' : 'atShop')}{w.address && <>{t('comma')}<bdi>{w.address}</bdi></>}</dd></div>{w.barberId !== 'any' && <div><dt>{t('askedFor')}</dt><dd>{i.of(s.barbers.find(b => b.id === w.barberId))}</dd></div>}{w.trial && <div><dt>{t('trial')}</dt><dd>{t('trialWanted')}</dd></div>}<div><dt>{t('estimate')}</dt><dd className="num">{i.money(w.estimate, s.settings.currency)}</dd></div></dl>
      {w.note && <p className="note"><bdi>{w.note}</bdi></p>}
      <div className="row"><a className="btn btn-line btn-small" href={whatsappLink(phone)} target="_blank" rel="noreferrer"><MessageCircle size={16} />{t('whatsapp')}</a><a className="btn btn-line btn-small" href={'tel:' + w.phone.replace(/[^\d+]/g, '')}><bdi dir="ltr">{w.phone}</bdi></a>{booking && <Button small onClick={() => { onClose(); open(booking) }}>{t('openBooking')}</Button>}</div>
      {waiting && <form className="panel stack" onSubmit={e => { e.preventDefault(); void run(async () => { await act('POST', 'staff/weddings/' + w.id, { action: 'offer', price: Number(f.price), deposit: Number(f.deposit) || 0, start: minutes(f.start), end: minutes(f.end), barberIds: ids, note: f.note, trial: trial ? { date: tDate, start: minutes(tTime) } : null }, t('offerSent')); onClose() }) }}>
        <h3>{t(o ? 'changeOffer' : 'yourOffer')}</h3>
        <div className="grid2 two"><Field label={t('price')} type="number" inputMode="numeric" min={0} dir="ltr" required value={f.price} onChange={set('price')} /><Field label={t('deposit')} type="number" inputMode="numeric" min={0} max={Number(f.price) || 0} dir="ltr" value={f.deposit} onChange={set('deposit')} hint={t('depositHint')} /><Field label={t('from')} type="time" step={300} required value={f.start} onChange={set('start')} /><Field label={t('to')} type="time" step={300} required value={f.end} onChange={set('end')} /></div>
        {owner && team.length + s.barbers.length > 1 && <fieldset><legend>{t('whoGoes')}</legend><div className="row chips">{(team.length ? team : s.barbers.filter(b => b.active)).map(b => <button key={b.id} type="button" className="chip" aria-pressed={ids.includes(b.id)} onClick={() => setIds(ids.includes(b.id) ? ids.filter(x => x !== b.id) : [...ids, b.id])}>{i.of(b)}</button>)}</div></fieldset>}
        {busy.length > 0 && <p className="notice">{t('offerClash', { n: busy.length })}</p>}
        <Toggle label={t('trialAdd')} on={trial} onChange={setTrial} />{trial && <div className="grid2"><Field label={t('date')} type="date" min={s.today} max={addDays(w.date, -1)} required value={tDate} onChange={e => setTDate(e.target.value)} /><Field label={t('time')} type="time" step={300} required value={tTime} onChange={e => setTTime(e.target.value)} /></div>}
        <Area label={t('message')} hint={t('optional')} rows={2} max={300} auto value={f.note} onChange={note => setF({ ...f, note })} />
        <div className="row between"><Button kind="quiet" className="bad" onClick={() => setSure(true)}>{t('sayNo')}</Button><Button type="submit" busy={run.busy} disabled={!ids.length}>{t(o ? 'sendAgain' : 'sendOffer')}</Button></div></form>}
      {sure && <Confirm title={t('sayNo')} text={t('sayNoText')} yes={t('sayNo')} no={t('back')} onClose={() => setSure(false)} onYes={async () => { await act('POST', 'staff/weddings/' + w.id, { action: 'decline' }); onClose() }} />}
    </Sheet>
  )
}
