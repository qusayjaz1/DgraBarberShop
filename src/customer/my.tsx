import { useCallback, useEffect, useMemo, useState } from 'react'
import { ExternalLink, Phone, Star } from 'lucide-react'
import type { CustomerBooking } from '../../shared/types.ts'
import { movedTo, quietOff, sum } from '../../shared/quiet.ts'
import { api } from '../lib/api.ts'
import { remembered, tickets, useShop } from '../lib/data.tsx'
import { useI18n } from '../lib/i18n.tsx'
import { carried, go, handoff } from '../lib/router.ts'
import { Bell } from '../bell.tsx'
import { BookingBell, Deposit, Earlier, Friend, Late } from './ahead.tsx'
import { tileOf } from '../heads.ts'
import { Area, Button, Confirm, CutPic, Field, Segments, Sheet, useRun, useToast } from '../ui.tsx'
import { Party } from './book.tsx'
import { StampRow } from './home.tsx'
import { TicketCard, TimePicker } from './parts.tsx'
import { MyPictures } from './pictures.tsx'

export function My() {
  const { t, error } = useI18n(), toast = useToast(), run = useRun(), start = useMemo(() => { const code = carried('code'); return code ? { code, phone: tickets.here().find(x => x.code === code)?.phone } : handoff }, [])
  const [code, setCode] = useState(start.code ?? ''), [phone, setPhone] = useState(start.phone ?? remembered.get('phone')), [found, setFound] = useState<CustomerBooking | null>(null), [mine, setMine] = useState<CustomerBooking[]>([])
  const find = useCallback(async (code: string, phone: string) => { const r = await api<CustomerBooking>('POST', 'my/find', { code, phone }); tickets.add({ code: r.booking.code, phone }); setFound(r) }, [])
  useEffect(() => {
    if (start.code && start.phone) find(start.code, start.phone).catch(e => toast(error(e), true))
    void Promise.all(tickets.here().filter(x => !x.wedding).map(x => api<CustomerBooking>('POST', 'my/find', { code: x.code, phone: x.phone }).catch(e => { if (e.message === 'notFound') tickets.drop(x.code); return null }))).then(l => setMine(l.filter(x => x !== null)))
  }, [])
  const onChange = (r: CustomerBooking) => { setFound(r); setMine(l => l.map(x => x.booking.code === r.booking.code ? r : x)) }
  const live = mine.filter(m => m.booking.status === 'booked').map(m => ({ code: m.booking.code, phone: m.booking.phone }))
  if (found) return <Mine key={found.booking.code} data={found} onChange={onChange} onBack={() => setFound(null)} />
  return (
    <div className="wrap narrow page">
      <h1>{t('findTitle')}</h1>
      {mine.length > 0 && <><h2 className="sub">{t('savedHere')}</h2><ul className="choices">{mine.sort((a, b) => (b.booking.date + b.booking.start).localeCompare(a.booking.date + a.booking.start)).map(m => <li key={m.booking.code}><MineRow m={m} onOpen={() => setFound(m)} /></li>)}</ul>{live.length > 0 && <Bell key={live.length} why="bellBooking" code={live[0].code} tickets={live} />}</>}
      <form className="stack panel" onSubmit={e => { e.preventDefault(); void run(() => find(code, phone)) }}>
        <Field label={t('code')} value={code} onChange={e => setCode(e.target.value.toUpperCase())} maxLength={10} dir="ltr" autoCapitalize="characters" autoComplete="off" className="code-input" />
        <Field label={t('phone')} value={phone} onChange={e => setPhone(e.target.value)} type="tel" autoComplete="tel" dir="ltr" />
        <Button type="submit" busy={run.busy} disabled={!code.trim() || !phone.trim()}>{t('find')}</Button>
      </form>
    </div>
  )
}
function MineRow({ m, onOpen }: { m: CustomerBooking; onOpen: () => void }) {
  const i = useI18n(), b = m.booking
  return <button type="button" className="choice" onClick={onOpen}>{b.cut && <span className="mini-tile" style={{ background: tileOf(b.cut.art) }}><CutPic cut={b.cut} fade={b.cut.fade} /></span>}<span className="grow"><b>{i.names(b.items)}</b><small className="muted num">{i.day(b.date, b.start, { weekday: 'short', day: 'numeric', month: 'short' })} <bdi>{i.time(b.start)}</bdi></small></span><Status s={b.status} /></button>
}
export const Status = ({ s }: { s: CustomerBooking['booking']['status'] }) => { const { t } = useI18n(); return <span className={`status status-${s}`}>{t(`st_${s}`)}</span> }

function Mine({ data, onChange, onBack }: { data: CustomerBooking; onChange: (r: CustomerBooking) => void; onBack: () => void }) {
  const i = useI18n(), { t } = i, { config: c, refresh } = useShop(), run = useRun(), toast = useToast(), b = data.booking, l = data.loyalty
  const [sheet, setSheet] = useState<'' | 'move' | 'cancel'>(''), [when, setWhen] = useState<{ date: string; start: number | null }>({ date: b.date, start: null }), [rating, setRating] = useState(0), [text, setText] = useState('')
  const group = data.party.filter(p => p.status === 'booked'), [who2, setWho2] = useState<'one' | 'all'>('all'), everyone = group.length > 1 && who2 === 'all'
  // What the visit costs at the time that was picked, by the same rule as the shop's side.
  const moving = everyone ? group.map(p => ({ ...p, paid: p.code === b.code && data.deposit?.state === 'paid' ? data.deposit.amount : 0 })) : [{ ...b, paid: data.deposit?.state === 'paid' ? data.deposit.amount : 0 }], was = sum(moving), price = when.start === null ? was : moving.reduce((n, p) => n + sum(movedTo(p.items, quietOff(c.settings, when.date, when.start!), p.paid)), 0), money = (n: number) => i.money(n, c.settings.currency)
  const who = { code: b.code, phone: b.phone }, act = async (path: string, body = {}) => { onChange(await api<CustomerBooking>('POST', 'my/' + path, { ...who, ...body })); void refresh() }
  return (
    <div className="wrap mine page">
      <div className="stack">
        <h1>{t(`st_${b.status}`)}</h1>
        {data.party.length > 1 && <Party data={data} total />}
        <Late data={data} onChange={onChange} />
        <Earlier data={data} onChange={onChange} onTaken={() => { toast(t('moved')); void refresh() }} />
        <Deposit data={data} onChange={onChange} />
        {b.status === 'booked' && <><div className="row"><Button disabled={!data.canChange} onClick={() => setSheet('move')}>{t('change')}</Button><Button kind="line" disabled={!data.canChange} onClick={() => setSheet('cancel')}>{t('cancelBooking')}</Button></div>
          {!data.canChange && <p className="muted">{t('lateNotice', { n: c.settings.cancelHours })}</p>}{!data.canChange && c.settings.phone && <a className="btn btn-line" href={'tel:' + c.settings.phone.replace(/[^\d+]/g, '')}><Phone size={18} />{t('call')} <bdi dir="ltr">{c.settings.phone}</bdi></a>}</>}
        {b.status === 'booked' && <BookingBell data={data} onChange={onChange} />}
        {(b.status === 'done' || b.status === 'cancelled' || b.status === 'noshow') && <div className="row"><Button onClick={() => go('book', { styleId: b.cut?.id, fade: b.cut?.fade, serviceIds: b.items.map(x => x.id), barberId: b.barberId })}>{t('again')}</Button></div>}
        {b.status === 'done' && c.settings.googleReview && <section className="panel stack" aria-label={t('googleTitle')}><div><h2>{t('googleTitle')}</h2><p className="muted">{t('googleText')}</p></div><div><a className="btn btn-line" href={c.settings.googleReview} target="_blank" rel="noreferrer"><ExternalLink size={18} />{t('googleWrite')}</a></div></section>}
        {b.status === 'done' && !b.reviewed && <form className="panel stack" onSubmit={e => { e.preventDefault(); void run(async () => { await act('review', { rating, text }); toast(t('thanks')) }) }}>
          <h2>{t('rate')}</h2><div className="rate" role="radiogroup" aria-label={t('rate')}>{[1, 2, 3, 4, 5].map(n => <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={t('star', { n })} className={n <= rating ? 'on' : ''} onClick={() => setRating(n)}><Star size={30} /></button>)}</div>
          <Area label={t('rateText')} hint={t('noteHint')} value={text} onChange={setText} max={400} auto /><Button type="submit" disabled={!rating} busy={run.busy}>{t('sendReview')}</Button></form>}
        <Friend data={data} onChange={onChange} />
        <MyPictures data={data} onChange={onChange} />
        {l.every > 0 && <div className="panel loyalty"><h2>{t('loyalty')}</h2><StampRow every={l.every} stamps={l.stamps} /><p>{l.free ? t('loyaltyFree') : t('loyaltyLeft', { n: l.every - l.stamps })}</p></div>}
        <button type="button" className="text-btn" onClick={onBack}>{t('findTitle')}</button>
      </div>
      <TicketCard {...b} barber={i.of(c.barbers.find(x => x.id === b.barberId))} />
      {sheet === 'cancel' && <Confirm title={t('cancelSure')} text={t('cancelText')} extra={group.length > 1 && <Segments label={t('people')} value={who2} onChange={setWho2} options={[{ value: 'all', label: t('everyoneN', { n: group.length }) }, { value: 'one', label: t('onlyOne', { n: b.name }) }]} />} yes={t('cancelBooking')} no={t('keep')} onClose={() => setSheet('')} onYes={async () => { await act('cancel', { everyone }); toast(t('cancelled')) }} />}
      {sheet === 'move' && <Sheet wide title={t('change')} onClose={() => setSheet('')}>{group.length > 1 && <Segments label={t('people')} value={who2} onChange={setWho2} options={[{ value: 'all', label: t('everyoneN', { n: group.length }) }, { value: 'one', label: t('onlyOne', { n: b.name }) }]} />}<TimePicker serviceIds={b.items.map(x => x.id)} barberId={b.barberId} length={everyone ? data.partyMinutes : b.end - b.start} value={when} onPick={setWhen} /><div className="row end sticky with-price">{price !== was && <p className="ahead" role="status">{t('newPrice', { n: money(price), m: money(was) })}</p>}<Button busy={run.busy} disabled={when.start === null} onClick={() => run(async () => { await act('move', { date: when.date, start: when.start, barberId: b.barberId, everyone, price }); setSheet(''); toast(t('moved')) })}>{when.start === null ? t('change') : <>{t('change')}: <bdi className="num">{i.time(when.start)}</bdi></>}</Button></div></Sheet>}
    </div>
  )
}
