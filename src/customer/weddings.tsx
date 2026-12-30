import { Check, Minus, Phone, Plus } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Package, WeddingView } from '../../shared/types.ts'
import { addDays, hhmm, minutes } from '../../shared/time.ts'
import { quote } from '../../shared/weddings.ts'
import { Bell } from '../bell.tsx'
import { api } from '../lib/api.ts'
import { remembered, tickets, useShop } from '../lib/data.tsx'
import { useI18n } from '../lib/i18n.tsx'
import { handoff } from '../lib/router.ts'
import { Area, Button, Confirm, Face, Field, Rolling, Segments, Toggle, useRun, useToast } from '../ui.tsx'
import { TicketCard } from './parts.tsx'

export const WeddingStatus = ({ s }: { s: WeddingView['status'] }) => { const { t } = useI18n(); return <span className={`status status-${{ new: 'done', offered: 'noshow', accepted: 'booked', declined: 'cancelled', cancelled: 'cancelled' }[s]}`}>{t(`w_${s}`)}</span> }

/** What one more person costs, how long it all takes and who it is for, in one line. */
export function PackageLine({ p, currency }: { p: Package; currency: string }) {
  const i = useI18n(), { t } = i, m = (n: number) => i.money(n, currency)
  return <small className="muted">{[t('forPeople', { n: p.people }), p.extra > 0 && t('eachMore', { n: m(p.extra) }), t('min', { n: p.minutes }), p.place !== 'shop' && (p.travel ? t('atHomeFor', { n: m(p.travel) }) : t('atHomeOnly'))].filter(Boolean).join(t('comma'))}</small>
}

export function Weddings() {
  const { error } = useI18n(), toast = useToast(), start = useMemo(() => handoff, []), [open, setOpen] = useState<{ view: WeddingView; phone: string } | null>(null), [mine, setMine] = useState<{ view: WeddingView; phone: string }[]>([])
  const find = async (code: string, phone: string) => { const view = await api<WeddingView>('POST', 'weddings/find', { code, phone }); tickets.add({ code: view.code, phone, wedding: true }); setOpen({ view, phone }) }
  useEffect(() => {
    if (start.code) find(start.code, start.phone ?? '').catch(e => toast(error(e), true))
    void Promise.all(tickets.here().filter(x => x.wedding).map(async x => { try { return { view: await api<WeddingView>('POST', 'weddings/find', { code: x.code, phone: x.phone }), phone: x.phone } } catch (e) { if ((e as Error).message === 'notFound') tickets.drop(x.code); return null } })).then(l => setMine(l.filter(x => x !== null)))
  }, [])
  const save = (view: WeddingView, phone: string) => { setOpen({ view, phone }); setMine(l => [{ view, phone }, ...l.filter(x => x.view.code !== view.code)]); scrollTo({ top: 0, behavior: 'smooth' }) }
  return open ? <Asked key={open.view.code} {...open} onChange={v => save(v, open.phone)} onBack={() => setOpen(null)} /> : <Ask mine={mine} onOpen={setOpen} onFind={find} onSent={save} />
}

function Ask({ mine, onOpen, onFind, onSent }: { mine: { view: WeddingView; phone: string }[]; onOpen: (x: { view: WeddingView; phone: string }) => void; onFind: (code: string, phone: string) => Promise<void>; onSent: (v: WeddingView, phone: string) => void }) {
  const i = useI18n(), { t } = i, { config: c } = useShop(), run = useRun(), look = useRun(), start = useMemo(() => handoff, []), money = (n: number) => i.money(n, c.settings.currency)
  const [packId, setPack] = useState(c.packages.some(p => p.id === start.packageId) ? start.packageId! : c.packages[0].id), p = c.packages.find(x => x.id === packId) ?? c.packages[0]
  const [spot, setSpot] = useState<'shop' | 'away'>('shop'), place = p.place === 'both' ? spot : p.place, [people, setPeople] = useState(p.people), [date, setDate] = useState(start.date ?? ''), [ready, setReady] = useState('17:00'), team = c.barbers.filter(b => b.weddings), [barberId, setBarber] = useState(team.some(b => b.id === start.barberId) ? start.barberId! : 'any'), [trial, setTrial] = useState(false)
  const [address, setAddress] = useState(''), [name, setName] = useState(remembered.get('name')), [phone, setPhone] = useState(remembered.get('phone')), [note, setNote] = useState(''), [tried, setTried] = useState(false), [code, setCode] = useState('')
  const sum = quote(p, { people, place }), bad = { date: !date, address: place === 'away' && !address.trim(), name: !name.trim(), phone: phone.replace(/\D/g, '').length < 9 }, form = useRef<HTMLFormElement>(null)
  const send = () => {
    setTried(true)
    if (Object.values(bad).some(Boolean)) { setTimeout(() => form.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus()); return }
    void run(async () => { const v = await api<WeddingView>('POST', 'weddings', { packageId: p.id, place, people, date, ready: minutes(ready), barberId, trial, address, name, phone, note, lang: i.lang }); tickets.add({ code: v.code, phone, wedding: true }); remembered.set('name', name); remembered.set('phone', phone); onSent(v, phone) })
  }
  return (
    <div className="wrap booking">
      <div className="booking-main stack wide-gap">
        <div className="stack"><h1>{t('groomTitle')}</h1><p className="lead">{t('groomLead')}</p></div>
        {mine.length > 0 && <section><h2 className="sub">{t('yourRequests')}</h2><ul className="choices">{mine.map(x => <li key={x.view.code}><button type="button" className="choice" onClick={() => onOpen(x)}><span className="grow"><b>{i.of(x.view.pack)}</b><small className="muted">{i.date(x.view.date)}</small></span><WeddingStatus s={x.view.status} /></button></li>)}</ul></section>}
        <form ref={form} id="groom" className="stack wide-gap" noValidate onSubmit={e => { e.preventDefault(); send() }}>
          <section><h2 className="sub">{t('whichPackage')}</h2><ul className="choices">{c.packages.map(x => <li key={x.id}><button type="button" className="choice" aria-pressed={x.id === p.id} onClick={() => { setPack(x.id); setPeople(x.people) }}><span className="tick">{x.id === p.id && <Check size={16} />}</span><span className="grow"><b>{i.of(x)}</b>{i.text(x, 'text') && <span className="choice-text">{i.text(x, 'text')}</span>}<PackageLine p={x} currency={c.settings.currency} /></span><strong className="num">{money(x.price)}</strong></button></li>)}</ul></section>
          <section className="stack"><h2 className="sub">{t('whenReady')}</h2><div className="grid2"><Field label={t('weddingDate')} type="date" min={c.today} max={addDays(c.today, 730)} value={date} onChange={e => setDate(e.target.value)} error={tried && bad.date ? t('e_time') : ''} /><Field label={t('readyBy')} type="time" step={900} value={ready} onChange={e => e.target.value && setReady(e.target.value)} hint={t('readyHint')} /></div><Toggle label={t('trialAsk')} on={trial} onChange={setTrial} /></section>
          <section className="stack"><h2 className="sub">{t('whereWho')}</h2>
            {p.place === 'both' && <Segments label={t('whereWho')} value={spot} onChange={setSpot} options={[{ value: 'shop', label: t('atShop') }, { value: 'away', label: t('atHome') }]} />}
            {place === 'away' && <Field label={t('address')} value={address} dir="auto" maxLength={200} autoComplete="street-address" onChange={e => setAddress(e.target.value)} error={tried && bad.address ? t('e_address') : ''} />}
            <div className="counter-row"><span><b>{t('howManyPeople')}</b><small className="muted">{t('withGroom')}</small></span><span className="counter-in"><button type="button" className="icon-btn" aria-label={t('oneLess')} disabled={people <= 1} onClick={() => setPeople(people - 1)}><Minus size={20} /></button><b className="num" role="status"><Rolling value={people} /></b><button type="button" className="icon-btn" aria-label={t('oneMore')} disabled={people >= 30} onClick={() => setPeople(people + 1)}><Plus size={20} /></button></span></div>
          </section>
          {team.length > 0 && <section><h2 className="sub">{t('step2')}</h2><ul className="choices"><li><button type="button" className="choice" aria-pressed={barberId === 'any'} onClick={() => setBarber('any')}><span className="tick">{barberId === 'any' && <Check size={16} />}</span><span className="grow"><b>{t('shopChooses')}</b></span></button></li>{team.map(b => <li key={b.id}><button type="button" className="choice" aria-pressed={barberId === b.id} onClick={() => setBarber(b.id)}><span className="tick">{barberId === b.id && <Check size={16} />}</span><Face name={i.of(b)} photo={b.photo} size={52} /><span className="grow"><b>{i.of(b)}</b><small className="muted">{i.text(b, 'specialty')}</small></span></button></li>)}</ul></section>}
          <section className="stack"><h2 className="sub">{t('step4')}</h2><div className="grid2"><Field label={t('name')} value={name} onChange={e => setName(e.target.value)} autoComplete="name" maxLength={60} dir="auto" error={tried && bad.name ? t('e_name') : ''} /><Field label={t('phone')} value={phone} onChange={e => setPhone(e.target.value)} type="tel" autoComplete="tel" dir="ltr" error={tried && bad.phone ? t('e_phone') : ''} /></div><Area label={t('groomNote')} hint={t('noteHint')} value={note} onChange={setNote} rows={2} max={400} auto /></section>
        </form>
        <details className="find-again"><summary>{t('findRequest')}</summary><form className="stack" onSubmit={e => { e.preventDefault(); void look(() => onFind(code, phone)) }}><div className="grid2"><Field label={t('code')} value={code} onChange={e => setCode(e.target.value.toUpperCase())} maxLength={10} dir="ltr" autoComplete="off" className="code-input" /><Field label={t('phone')} value={phone} onChange={e => setPhone(e.target.value)} type="tel" dir="ltr" /></div><div><Button type="submit" kind="line" busy={look.busy} disabled={!code.trim() || !phone.trim()}>{t('find')}</Button></div></form></details>
      </div>
      <aside className="booking-side"><TicketCard items={[{ ...p, price: sum.price }]} cut={{ ...p, id: 'groom', art: 'slick', photo: '', fade: '' }} date={date || undefined} people={people > 1 ? [t('nPeople', { n: people })] : []} barber={barberId === 'any' ? undefined : i.of(team.find(b => b.id === barberId))} price={sum.price} footer={<p className="muted">{t('estimateNote', { n: sum.minutes })}</p>} /></aside>
      <div className="dock"><span className="dock-sum"><small className="muted">{t('estimate')}</small><strong className="num">{money(sum.price)}</strong></span><Button type="submit" form="groom" busy={run.busy} disabled={!c.live}>{t('askPrice')}</Button></div>
    </div>
  )
}

function Asked({ view: w, phone, onChange, onBack }: { view: WeddingView; phone: string; onChange: (v: WeddingView) => void; onBack: () => void }) {
  const i = useI18n(), { t } = i, { config: c, refresh } = useShop(), run = useRun(), toast = useToast(), [sure, setSure] = useState(false), o = w.offer, money = (n: number) => i.money(n, c.settings.currency), span = (a: number, b: number) => <bdi dir="ltr" className="num">{hhmm(a)}–{hhmm(b)}</bdi>
  const answer = (action: 'accept' | 'decline') => api<WeddingView>('POST', 'weddings/answer', { code: w.code, phone, action, seen: w.offer }).catch(async e => { if ((e as Error).message === 'offerChanged') onChange(await api<WeddingView>('POST', 'weddings/find', { code: w.code, phone })); throw e }).then(v => { onChange(v); void refresh(); if (action === 'accept') toast(t('w_accepted')) }), call = c.settings.phone
  return (
    <div className="wrap mine page">
      <div className="stack">
        <h1>{t(w.status === 'offered' ? 'offerTitle' : `w_${w.status}`)}</h1>
        <p className="lead">{t(({ new: 'wText_new', offered: 'wText_offered', accepted: 'wText_accepted', declined: 'wText_declined', cancelled: 'wText_cancelled' } as const)[w.status])}</p>
        {o && w.status !== 'declined' && <dl className="offer">
          <div><dt>{t('price')}</dt><dd className="num"><b>{money(o.price)}</b></dd></div>
          {o.deposit > 0 && <div><dt>{t('deposit')}</dt><dd className="num">{money(o.deposit)}<small className="muted">{t('depositHow')}</small></dd></div>}
          <div><dt>{t('time')}</dt><dd>{i.date(w.date)}{t('comma')}{span(o.start, o.end)}</dd></div>
          <div><dt>{t('barber')}</dt><dd>{o.barberIds.map(id => i.of(c.barbers.find(b => b.id === id))).filter(Boolean).join(t('comma'))}</dd></div>
          {o.trial && <div><dt>{t('trial')}</dt><dd>{i.date(o.trial.date)}{t('comma')}<bdi className="num">{hhmm(o.trial.start)}</bdi></dd></div>}
          {o.note && <div><dt>{t('message')}</dt><dd><bdi>{o.note}</bdi></dd></div>}
        </dl>}
        {w.status === 'offered' && <div className="row"><Button busy={run.busy} onClick={() => run(() => answer('accept'))}>{t('acceptOffer')}</Button><Button kind="line" onClick={() => setSure(true)}>{t('declineOffer')}</Button></div>}
        {w.status === 'new' && <div className="row"><Button kind="line" onClick={() => setSure(true)}>{t('cancelRequest')}</Button></div>}
        {(w.status === 'new' || w.status === 'offered') && <Bell why="bellWedding" weddings={[{ code: w.code, phone }]} />}
        {call && <div className="row"><a className="btn btn-line" href={'tel:' + call.replace(/[^\d+]/g, '')}><Phone size={18} />{t('call')} <bdi dir="ltr">{call}</bdi></a></div>}
        <button type="button" className="text-btn" onClick={onBack}>{t('back')}</button>
      </div>
      <TicketCard items={[{ ...w.pack, price: o?.price ?? w.estimate }]} cut={{ ...w.pack, id: 'groom', art: 'slick', photo: '', fade: '' }} name={w.name} date={w.date} people={w.people > 1 ? [t('nPeople', { n: w.people })] : []} price={o?.price ?? w.estimate} code={w.code} footer={<p className="muted">{t('readyBy')} <bdi className="num">{hhmm(w.ready)}</bdi>{w.address && <>{t('comma')}<bdi>{w.address}</bdi></>}</p>} />
      {sure && <Confirm title={t('declineSure')} text={t('declineText')} yes={t(w.status === 'new' ? 'cancelRequest' : 'declineOffer')} no={t('back')} onClose={() => setSure(false)} onYes={() => answer('decline')} />}
    </div>
  )
}
