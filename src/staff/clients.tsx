import { MessageCircle, Phone, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { Booking, Customer } from '../../shared/types.ts'
import { asksDeposit, missed } from '../../shared/late.ts'
import { addDays } from '../../shared/time.ts'
import { api } from '../lib/api.ts'
import { useI18n } from '../lib/i18n.tsx'
import { StampRow } from '../customer/home.tsx'
import { Area, Button, Confirm, Face, Segments, Sheet } from '../ui.tsx'
import { History } from './booking-sheet.tsx'
import { ClientPictures } from './pictures.tsx'
import { bookingUrl } from '../lib/links.ts'
import { useAct, useStaff, whatsappLink } from './state.tsx'

export function Clients() {
  const i = useI18n(), { t } = i, { s, owner } = useStaff(), [q, setQ] = useState(''), [sort, setSort] = useState<'last' | 'spent'>('last'), [id, setId] = useState(''), [max, setMax] = useState(60), [who, setWho] = useState<'all' | 'away'>('all')
  /** Came at least once, not in the last six weeks, and has nothing booked. */
  const away = useMemo(() => { const since = addDays(s.today, -42), coming = new Set(s.bookings.filter(b => b.status === 'booked' || b.status === 'inChair').map(b => b.customerId)); return new Set(s.customers.filter(c => c.visits > 0 && !c.blocked && c.lastAt < since && !coming.has(c.id)).map(c => c.id)) }, [s.customers, s.bookings, s.today])
  const list = useMemo(() => { const w = q.trim().toLowerCase(), digits = w.replace(/\D/g, ''); return s.customers.filter(c => who === 'all' || away.has(c.id)).filter(c => !w || c.name.toLowerCase().includes(w) || (digits.length > 2 && (c.id.includes(digits.replace(/^0/, '')))) || c.note.toLowerCase().includes(w)).sort((a, b) => sort === 'spent' ? b.spent - a.spent : (b.lastAt || b.firstAt).localeCompare(a.lastAt || a.firstAt)) }, [s.customers, q, sort, who, away])
  const chosen = s.customers.find(c => c.id === id)
  return (
    <>
      <header className="desk-head"><h1>{t('clients')} <span className="muted num">{s.customers.length}</span></h1>{owner && <Segments label={t('clients')} value={sort} onChange={setSort} options={[{ value: 'last', label: t('sortLast') }, { value: 'spent', label: t('sortSpent') }]} />}</header>
      <Segments label={t('clients')} value={who} onChange={setWho} options={[{ value: 'all', label: t('all') }, { value: 'away', label: `${t('away')} (${away.size})` }]} />
      <label className="searchbox"><Search size={18} /><input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={t('search')} aria-label={t('search')} /></label>
      {list.length ? <ul className="rows clients">{list.slice(0, max).map(c => <li key={c.id} className={who === 'away' ? 'with-act' : ''}><button type="button" className="line" onClick={() => setId(c.id)}><Face name={c.name} size={40} /><span className="grow"><b><bdi>{c.name}</bdi></b><small dir="auto">{c.note || c.phone}</small></span><span className="num hide-s">{t('visitsN', { n: c.visits })}</span>{owner && <span className="num">{i.money(c.spent, s.settings.currency)}</span>}</button>{who === 'away' && <a className="btn btn-line btn-small" href={whatsappLink(c.id, t('awayText', { name: c.name, shop: i.text(s.settings, 'shopName'), link: bookingUrl(s.settings.bookingUrl) }))} target="_blank" rel="noreferrer" aria-label={`${t('whatsapp')}: ${c.name}`}><MessageCircle size={16} />{t('whatsapp')}</a>}</li>)}</ul> : <p className="empty">{t(!s.customers.length ? 'noClients' : who === 'away' && !q ? 'awayNone' : 'noMatch')}</p>}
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
      {owner && missed(c) > 0 && s.settings.depositAsk > 0 && !!s.settings.depositMissed && <div className="notice row between"><span>{asksDeposit(s.settings, c) ? t('missedNow') : <>{t('noShows')}: {missed(c)}</>}</span><Button small kind="line" busy={act.busy} onClick={() => act('PUT', 'staff/customers/' + c.id, { forgive: true }, t('saved'))}>{t('missedClear')}</Button></div>}
      {every > 0 && <div className="stack"><StampRow every={every} stamps={c.stamps} /><small className="muted">{t('stampsN', { n: c.stamps, m: every })}</small></div>}
      <form className="stack" onSubmit={e => { e.preventDefault(); void act('PUT', 'staff/customers/' + c.id, { note }, t('saved')) }}><Area label={t('clientNote')} hint={t('clientNoteHint')} value={note} onChange={setNote} auto /><Button type="submit" small busy={act.busy} disabled={note === c.note}>{t('save')}</Button></form>
      <ClientPictures customerId={c.id} />
      {past.length > 0 && <div><h3>{t('visits')}</h3><History list={past.slice(0, 12)} /></div>}
      {owner && <div className="row"><Button small kind="line" onClick={() => act('PUT', 'staff/customers/' + c.id, { blocked: !c.blocked }, t('saved'))}>{t(c.blocked ? 'unblockClient' : 'blockClient')}</Button><Button small kind="quiet" className="bad" onClick={() => setSure(true)}>{t('forget')}</Button></div>}
      {sure && <Confirm title={t('forgetSure')} text={t('forgetText')} yes={t('forget')} no={t('keep')} onClose={() => setSure(false)} onYes={async () => { await raw('DELETE', 'owner/customers/' + c.id); onClose() }} />}
    </Sheet>
  )
}
