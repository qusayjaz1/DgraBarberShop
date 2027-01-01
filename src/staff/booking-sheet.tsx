import { MessageCircle, Phone } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Booking, GiftCard, PayMethod } from '../../shared/types.ts'
import { visitWorth } from '../../shared/prices.ts'
import { hhmm } from '../../shared/time.ts'
import { NightNote, useWorkMinute } from './night.tsx'
import { api } from '../lib/api.ts'
import { useI18n } from '../lib/i18n.tsx'
import { Status } from '../customer/my.tsx'
import { tileOf } from '../heads.ts'
import { Area, Button, Confirm, CutPic, Field, Select, Sheet, SlidePay, Toggle } from '../ui.tsx'
import { basketItems, basketTotal, PayWith, Qty, type Basket } from './counter.tsx'
import { ClientPictures } from './pictures.tsx'
import { useAct, useStaff, whatsappLink } from './state.tsx'

export function BookingSheet() {
  const { opened, close, s } = useStaff(), live = s.bookings.find(x => x.id === opened), [last] = useState(live), b = live ?? last
  return b ? <Body key={b.status} b={b} onClose={close} /> : null
}

function Body({ b, onClose }: { b: Booking; onClose: () => void }) {
  const i = useI18n(), { t } = i, { s, owner } = useStaff(), act = useAct(), every = s.settings.loyaltyEvery, c = s.customers.find(x => x.id === b.customerId), money = (n: number) => i.money(n, s.settings.currency)
  const [view, setView] = useState<'' | 'pay' | 'move' | 'deposit'>(b.status === 'inChair' ? 'pay' : ''), [past, setPast] = useState<Booking[] | null>(null), [note, setNote] = useState(c?.note ?? '')
  const [amount, setAmount] = useState(String(b.price)), [tip, setTip] = useState(''), [method, setMethod] = useState<PayMethod>('cash'), [free, setFree] = useState(false), [basket, setBasket] = useState<Basket>({}), [code, setCode] = useState(''), [card, setCard] = useState<Pick<GiftCard, 'code' | 'balance' | 'pass'> | null>(null), [ending, setEnding] = useState(false), brought = c?.rewards?.find(r => !r.used), [thanks, setThanks] = useState(true)
  const [date, setDate] = useState(b.date), [time, setTime] = useState(hhmm(b.start)), [barberId, setBarber] = useState(b.barberId), moveTo = useWorkMinute()(date, barberId, time, b)
  useEffect(() => { if (b.customerId) api<Booking[]>('GET', 'staff/customers/' + b.customerId).then(l => setPast(l.filter(x => x.id !== b.id && x.status === 'done'))).catch(() => setPast([])) }, [b.customerId, b.id])
  const go = (body: object, said?: string, stay?: boolean) => act('POST', 'staff/bookings/' + b.id, body, said).then(ok => { if (ok && !stay) onClose(); return ok })
  const paid = b.deposit?.amount ?? 0, onPass = !free && card?.pass ? b.items.find(x => x.id === card.pass!.serviceId) : undefined, worth = card ? visitWorth(card) : 0
  // A prepaid visit is worth what was paid for it, whatever the list says today. The rest of the visit is paid as usual.
  const asked = free ? 0 : onPass ? Math.max(0, b.price - onPass.price) + worth : Number(amount) || 0
  // A friend they sent is worth something off, once, and never together with a free or a prepaid cut.
  const thanksOff = brought && thanks && !free && !onPass ? Math.min(brought.amount, Math.max(0, asked - paid)) : 0, cutPrice = asked - thanksOff, covered = onPass ? worth : card ? Math.min(card.balance, Math.max(0, cutPrice - paid)) : 0, total = cutPrice - paid - covered + (Number(tip) || 0) + basketTotal(s.products, basket), more = b.series ? s.bookings.filter(x => x.series === b.series && x.date > b.date && x.status === 'booked').length : 0
  const shelf = s.products.filter(p => p.active && p.stock > 0)
  const others = b.group ? s.bookings.filter(x => x.group === b.group && x.id !== b.id && x.status !== 'cancelled') : []
  const wedding = b.wedding ? s.weddings.find(w => w.id === b.wedding) : undefined, [ahead, setAhead] = useState(String(b.due || wedding?.offer?.deposit || ''))
  const checkCard = (use = code) => act.run(async () => {
    const g = await api<GiftCard>('GET', 'staff/gifts/' + encodeURIComponent(use))
    if (g.pass && !b.items.some(x => x.id === g.pass!.serviceId)) throw new Error('passService')
    if (g.pass && paid) throw new Error('passDeposit')
    setCode(use); setCard(g)
  }), passes = paid ? [] : s.passes.filter(p => p.customerId === b.customerId && b.items.some(x => x.id === p.serviceId))
  const pay = async () => {
    // A code nobody checked yet changes the sum, so it is checked first and the new sum is shown.
    if (!free && code && !card) { await checkCard(); return false }
    const ok = await go({ action: 'finish', payment: { amount: asked, reward: thanksOff > 0 || undefined, tip: Number(tip) || 0, method, free, giftCode: card?.code, giftAmount: card ? covered : undefined }, products: basketItems(basket) })
    if (!ok) setCard(null)
    return ok
  }
  return (
    <Sheet title={b.name} onClose={onClose}>
      <div className="bs-top">{b.cut && <span className="bs-cut" style={{ background: tileOf(b.cut.art) }}><CutPic cut={b.cut} fade={b.cut.fade} /></span>}<p className="grow"><b className="num">{i.day(b.date, b.start, { weekday: 'short', day: 'numeric', month: 'short' })}{t('comma')}<bdi dir="ltr">{i.time(b.start)}–{i.time(b.end)}</bdi></b><br />{i.names(b.items)}{b.items.some(x => x.full) && <>{t('comma')}{t('quietHour')}</>}{t('comma')}{i.of(s.barbers.find(x => x.id === b.barberId))}{b.cut && <><br />{t('cutWanted')}: {i.of(b.cut)}{b.cut.fade && <>{t('comma')}{t(b.cut.fade)}</>}</>}{b.series && <><br />{t('standing')}</>}{others.length > 0 && <><br />{t('people')}: {others.map((x, k) => <span key={x.id}>{k > 0 && t('comma')}<bdi>{x.name}</bdi></span>)}</>}</p><Status s={b.status} /></div>
      {b.status === 'booked' && !!b.late && <p className="notice">{t('lateSays', { n: b.late })}</p>}
      {b.note && <p className="note"><bdi>{b.note}</bdi></p>}
      {wedding && <p className="note">{t('weddings')}{t('comma')}{t('nPeople', { n: wedding.people })}{t('comma')}{t('readyBy')} <bdi className="num">{hhmm(wedding.ready)}</bdi>{wedding.address && <>{t('comma')}<bdi>{wedding.address}</bdi></>}</p>}
      {b.deposit && <p className="row"><span className="num">{t('depositPaid', { n: money(b.deposit.amount) })}{t('comma')}{t(b.deposit.method)}</span>{b.status !== 'done' && <Button small kind="line" busy={act.busy} onClick={() => go({ action: 'refund' }, t('saved'), true)}>{t('giveBack')}</Button>}</p>}
      {!!b.due && !b.deposit && b.status === 'booked' && view !== 'deposit' && <div className="notice row between"><span>{t(b.saidPaid ? 'dueCheck' : 'dueOpenStaff', { n: money(b.due) })}</span><span className="row"><Button small onClick={() => { setMethod('transfer'); setView('deposit') }}>{t('dueArrived')}</Button><Button small kind="line" busy={act.busy} onClick={() => go({ action: 'waive' }, t('saved'), true)}>{t('dueWaive')}</Button></span></div>}
      {b.payment && <p className="num">{t('paid', { n: money(b.payment.amount) })}{b.payment.tip > 0 && <>{t('comma')}{t('tip')} {money(b.payment.tip)}</>}{t('comma')}{t(b.payment.method)}{b.payment.gift && <>{t('comma')}{t(b.payment.gift.visit ? 'prepaid' : 'giftCard')} <bdi dir="ltr">{b.payment.gift.code}</bdi> ({money(b.payment.gift.amount)})</>}{!!b.payment.reward && <>{t('comma')}{t('friendCame', { n: money(b.payment.reward) })}</>}</p>}

      <ClientPictures customerId={b.customerId} b={b} />
      {b.status === 'booked' && view === '' && <div className="row"><Button busy={act.busy} onClick={() => go({ action: 'start' })}>{t('start')}</Button><Button kind="line" onClick={() => setView('pay')}>{t('finish')}</Button><Button kind="line" onClick={() => setView('move')}>{t('move')}</Button>{!b.deposit && !b.due && (wedding || b.price >= 200) && <Button kind="line" onClick={() => setView('deposit')}>{t('takeDeposit')}</Button>}<Button kind="line" busy={act.busy} onClick={() => go({ action: 'noshow' })}>{t('noShow')}</Button><Button kind="quiet" className="bad" busy={act.busy} onClick={() => more ? setEnding(true) : go({ action: 'cancel' }, t('cancelled'))}>{t('cancelBooking')}</Button></div>}
      {view === 'deposit' && b.status === 'booked' && !b.deposit && <form className="panel stack" onSubmit={e => e.preventDefault()}><h3>{t('takeDeposit')}</h3><Field label={t('amount')} type="number" inputMode="numeric" min={1} max={b.price} required dir="ltr" value={ahead} onChange={e => setAhead(e.target.value)} /><PayWith value={method} onChange={setMethod} /><SlidePay amount={money(Number(ahead) || 0)} busy={act.busy} disabled={!Number(ahead)} onPay={() => go({ action: 'deposit', amount: Number(ahead), method }, t('saved'), true).then(ok => { if (ok) setView(''); return ok })} /><div><Button kind="line" onClick={() => setView('')}>{t('back')}</Button></div></form>}
      {view === 'move' && <form className="panel stack" onSubmit={e => { e.preventDefault(); void go({ action: 'move', date, start: moveTo, barberId }, t('moved')) }}>
        <div className="grid2"><Field label={t('date')} type="date" value={date} onChange={e => setDate(e.target.value)} required /><Field label={t('time')} type="time" step={300} value={time} onChange={e => setTime(e.target.value)} required />{owner && <Select label={t('barber')} value={barberId} onChange={setBarber} options={s.barbers.filter(x => x.active).map(x => ({ value: x.id, label: i.of(x) }))} />}</div><NightNote date={date} start={moveTo} />
        <div className="row end"><Button kind="line" onClick={() => setView('')}>{t('back')}</Button><Button type="submit" busy={act.busy}>{t('move')}</Button></div></form>}
      {view === 'pay' && (b.status === 'inChair' || b.status === 'booked') && <form className="panel stack" onSubmit={e => e.preventDefault()}>
        <h3>{t('checkout')}</h3>
        {c && every > 0 && c.stamps >= every && !paid && <Toggle label={t('freeCut')} on={free} onChange={setFree} />}
        {brought && !free && !onPass && asked > paid && <Toggle label={t('friendCame', { n: money(Math.min(brought.amount, asked - paid)) })} on={thanks} onChange={setThanks} />}
        {!free && passes.map(p => <Toggle key={p.code} label={`${t('prepaid')}${t('comma')}${t('passLeft', { n: p.left, m: p.visits })}`} on={card?.code === p.code} onChange={v => { if (v) void checkCard(p.code); else { setCard(null); setCode('') } }} />)}
        {onPass && <p className="note" role="status">{t('passPays', { n: i.of(onPass) })} {t('passLeft', { n: card!.pass!.left - 1, m: card!.pass!.visits })}</p>}
        <div className="grid2"><Field label={t('amount')} type="number" inputMode="numeric" min={paid} value={free ? '0' : onPass ? String(asked) : amount} disabled={free || !!onPass} onChange={e => setAmount(e.target.value)} dir="ltr" /><Field label={t('tip')} type="number" inputMode="numeric" min={0} value={tip} placeholder="0" onChange={e => setTip(e.target.value)} dir="ltr" /></div>
        {shelf.length > 0 && <details><summary>{t('tabProducts')}</summary><ul className="pick-goods">{shelf.map(p => <li key={p.id}><span className="grow">{i.of(p)} <small className="muted num">{money(p.price)}</small></span>{basket[p.id] ? <Qty name={i.of(p)} n={basket[p.id]} max={p.stock} onChange={n => setBasket(x => ({ ...x, [p.id]: n }))} /> : <Button small kind="line" onClick={() => setBasket(x => ({ ...x, [p.id]: 1 }))}>{t('add')}</Button>}</li>)}</ul></details>}
        {!free && <details><summary>{t('cardCode')}</summary><div className="gift-use"><Field label={t('giftCodeLabel')} value={code} dir="ltr" className="code-input" autoComplete="off" maxLength={12} onChange={e => { setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')); setCard(null) }} /><Button kind="line" busy={act.busy} disabled={code.length < 6} onClick={() => void checkCard()}>{t('checkGift')}</Button></div>{card && !card.pass && <p role="status">{t('giftLeft', { n: money(card.balance) })}{covered > 0 && <><br />{t('giftCovers', { n: money(covered) })}</>}</p>}</details>}
        {paid > 0 && <p className="num">{t('depositPaid', { n: money(paid) })}</p>}
        <PayWith value={method} onChange={setMethod} />
        <SlidePay amount={money(total)} busy={act.busy} onPay={pay} /></form>}
      {(b.status === 'inChair' || b.status === 'done' || b.status === 'noshow') && <button type="button" className="text-btn" onClick={() => go({ action: 'undo' }, undefined, true)}>{t('undo')}</button>}

      {b.phone && <div className="row"><a className="btn btn-line btn-small" href={'tel:' + b.phone.replace(/[^\d+]/g, '')}><Phone size={16} /><bdi dir="ltr">{b.phone}</bdi></a><a className="btn btn-line btn-small" href={whatsappLink(b.customerId)} target="_blank" rel="noreferrer"><MessageCircle size={16} />{t('whatsapp')}</a></div>}
      {c && <><p className="muted">{c.visits ? t('visitsN', { n: c.visits }) : t('firstVisit')}{c.noShows > 0 && <>{t('comma')}{t('noShows')}: {c.noShows}</>}{every > 0 && <>{t('comma')}{t('stampsN', { n: c.stamps, m: every })}</>}</p>
        <form className="stack" onSubmit={e => { e.preventDefault(); void act('PUT', 'staff/customers/' + c.id, { note }, t('saved')) }}><Area label={t('clientNote')} hint={t('clientNoteHint')} rows={2} value={note} onChange={setNote} auto />{note !== c.note && <Button small type="submit" busy={act.busy}>{t('save')}</Button>}</form></>}
      {past && past.length > 0 && <div><h3>{t('visits')}</h3><History list={past.slice(0, 5)} /></div>}
      {ending && <Confirm title={t('cancelSure')} text={t('standing')} yes={t('cancelLater')} no={t('onlyOne', { n: i.date(b.date, { day: 'numeric', month: 'short' }) })} onNo={() => go({ action: 'cancel' }, t('cancelled'))} onYes={() => go({ action: 'cancel', later: true }, t('cancelled'))} onClose={() => setEnding(false)} />}
    </Sheet>
  )
}

export function History({ list }: { list: Booking[] }) {
  const i = useI18n(), { s } = useStaff()
  return <ul className="history">{list.map(x => <li key={x.id}><span className="num">{i.date(x.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span><span>{i.names(x.items)}{x.note && <small className="muted"><bdi>{x.note}</bdi></small>}</span><span className="num">{x.payment ? i.money(x.payment.amount, s.settings.currency) : <Status s={x.status} />}</span></li>)}</ul>
}
