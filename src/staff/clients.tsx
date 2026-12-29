import { MessageCircle, Phone, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { Booking, Customer } from '../../shared/types.ts'
import { api } from '../lib/api.ts'
import { useI18n } from '../lib/i18n.tsx'
import { StampRow } from '../customer/home.tsx'
import { Area, Button, Confirm, Face, Segments, Sheet } from '../ui.tsx'
import { History } from './booking-sheet.tsx'
import { useAct, useStaff, whatsappLink } from './state.tsx'

export function Clients() {
  const i = useI18n(), { t } = i, { s, owner } = useStaff(), [q, setQ] = useState(''), [sort, setSort] = useState<'last' | 'spent'>('last'), [id, setId] = useState(''), [max, setMax] = useState(60)
  const list = useMemo(() => { const w = q.trim().toLowerCase(), digits = w.replace(/\D/g, ''); return s.customers.filter(c => !w || c.name.toLowerCase().includes(w) || (digits.length > 2 && (c.id.includes(digits.replace(/^0/, '')))) || c.note.toLowerCase().includes(w)).sort((a, b) => sort === 'spent' ? b.spent - a.spent : (b.lastAt || b.firstAt).localeCompare(a.lastAt || a.firstAt)) }, [s.customers, q, sort])
  const chosen = s.customers.find(c => c.id === id)
  return (
    <>
      <header className="desk-head"><h1>{t('clients')} <span className="muted num">{s.customers.length}</span></h1>{owner && <Segments label={t('clients')} value={sort} onChange={setSort} options={[{ value: 'last', label: t('sortLast') }, { value: 'spent', label: t('sortSpent') }]} />}</header>
      <label className="searchbox"><Search size={18} /><input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={t('search')} aria-label={t('search')} /></label>
      {list.length ? <ul className="rows clients">{list.slice(0, max).map(c => <li key={c.id}><button type="button" className="line" onClick={() => setId(c.id)}><Face name={c.name} size={40} /><span className="grow"><b><bdi>{c.name}</bdi></b><small dir="auto">{c.note || c.phone}</small></span><span className="num hide-s">{t('visitsN', { n: c.visits })}</span>{owner && <span className="num">{i.money(c.spent, s.settings.currency)}</span>}</button></li>)}</ul> : <p className="empty">{t(s.customers.length ? 'noMatch' : 'noClients')}</p>}
      {list.length > max && <Button kind="line" onClick={() => setMax(max + 100)}>{t('more')}</Button>}
      {chosen && <ClientSheet key={id} c={chosen} onClose={() => setId('')} />}
    </>
  )
}

function ClientSheet({ c, onClose }: { c: Customer; onClose: () => void }) {
  const i = useI18n(), { t } = i, { s, owner, act: raw } = useStaff(), act = useAct(), [note, setNote] = useState(c.note), [past, setPast] = useState<Booking[]>([]), [sure, setSure] = useState(false), every = s.settings.loyaltyEvery
  useEffect(() => { api<Booking[]>('GET', 'staff/customers/' + c.id).then(setPast).catch(() => {}) }, [c.id])
  return (
    <Sheet title={c.name} onClose={onClose}>
      <div className="row"><a className="btn btn-line btn-small" href={'tel:' + c.phone.replace(/[^\d+]/g, '')}><Phone size={16} /><bdi dir="ltr">{c.phone}</bdi></a><a className="btn btn-line btn-small" href={whatsappLink(c.id)} target="_blank" rel="noreferrer"><MessageCircle size={16} />{t('whatsapp')}</a></div>
      <dl className="tally small"><div><dt>{t('visits')}</dt><dd className="num">{c.visits}</dd></div>{owner && <div><dt>{t('spent')}</dt><dd className="num">{i.money(c.spent, s.settings.currency)}</dd></div>}<div><dt>{t('noShows')}</dt><dd className="num">{c.noShows}</dd></div></dl>
      {every > 0 && <div className="stack"><StampRow every={every} stamps={c.stamps} /><small className="muted">{t('stampsN', { n: c.stamps, m: every })}</small></div>}
      <form className="stack" onSubmit={e => { e.preventDefault(); void act('PUT', 'staff/customers/' + c.id, { note }, t('saved')) }}><Area label={t('clientNote')} hint={t('clientNoteHint')} value={note} onChange={setNote} auto /><Button type="submit" small busy={act.busy} disabled={note === c.note}>{t('save')}</Button></form>
      {past.length > 0 && <div><h3>{t('visits')}</h3><History list={past.slice(0, 12)} /></div>}
      {owner && <div className="row"><Button small kind="line" onClick={() => act('PUT', 'staff/customers/' + c.id, { blocked: !c.blocked }, t('saved'))}>{t(c.blocked ? 'unblockClient' : 'blockClient')}</Button><Button small kind="quiet" className="bad" onClick={() => setSure(true)}>{t('forget')}</Button></div>}
      {sure && <Confirm title={t('forgetSure')} text={t('forgetText')} yes={t('forget')} no={t('keep')} onClose={() => setSure(false)} onYes={async () => { await raw('DELETE', 'owner/customers/' + c.id); onClose() }} />}
    </Sheet>
  )
}
