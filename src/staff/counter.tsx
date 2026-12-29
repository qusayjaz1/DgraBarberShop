import { AnimatePresence, motion } from 'motion/react'
import { Minus, Plus, Undo2 } from 'lucide-react'
import { useState } from 'react'
import type { GiftCard, PayMethod, Product } from '../../shared/types.ts'
import { api } from '../lib/api.ts'
import { useI18n } from '../lib/i18n.tsx'
import { Button, Confirm, ease, Field, ProductPic, Segments, useRun } from '../ui.tsx'
import { useAct, useStaff } from './state.tsx'

export type Basket = Record<string, number>
export const basketTotal = (list: Product[], b: Basket) => list.reduce((n, p) => n + p.price * (b[p.id] ?? 0), 0)
export const basketItems = (b: Basket) => Object.entries(b).filter(([, qty]) => qty > 0).map(([id, qty]) => ({ id, qty }))
export function PayWith({ value, onChange }: { value: PayMethod; onChange: (m: PayMethod) => void }) {
  const { t } = useI18n()
  return <Segments label={t('howPaid')} value={value} onChange={onChange} options={(['cash', 'card', 'transfer'] as const).map(value => ({ value, label: t(value) }))} />
}
export function Qty({ n, max, onChange, name }: { n: number; max: number; onChange: (n: number) => void; name: string }) {
  const { t } = useI18n()
  return <span className="qty"><button type="button" className="icon-btn" aria-label={`${name}: ${t('oneLess')}`} onClick={() => onChange(n - 1)}><Minus size={18} /></button><b className="num" aria-live="polite">{n}</b><button type="button" className="icon-btn" aria-label={`${name}: ${t('oneMore')}`} disabled={n >= max} onClick={() => onChange(n + 1)}><Plus size={18} /></button></span>
}

export function Counter() {
  const i = useI18n(), { t } = i, { s, owner } = useStaff(), act = useAct(), [basket, setBasket] = useState<Basket>({}), [method, setMethod] = useState<PayMethod>('cash')
  const money = (n: number) => i.money(n, s.settings.currency), list = s.products.filter(p => p.active), chosen = list.filter(p => basket[p.id]), total = basketTotal(list, basket), lately = [...s.sales].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 12)
  const put = (id: string, n: number) => setBasket(b => ({ ...b, [id]: n }))
  return (
    <>
      <header className="desk-head"><h1>{t('counter')}</h1></header>
      <div className="counter">
        {list.length ? <ul className="goods">{list.map(p => { const n = basket[p.id] ?? 0; return (
          <li key={p.id}><button type="button" className="good" disabled={n >= p.stock} aria-pressed={n > 0} onClick={() => put(p.id, n + 1)}><span className="good-pic"><ProductPic photo={p.photo} n={s.products.indexOf(p)} />{n > 0 && <b className="good-n num">{n}</b>}</span><b>{i.of(p)}</b><span className="good-line"><span className="num">{money(p.price)}</span><small className={p.stock <= p.lowAt ? 'num bad' : 'num muted'}>{p.stock ? t('leftN', { n: p.stock }) : t('soldOut')}</small></span></button></li>
        ) })}</ul> : <p className="empty">{t('noProducts')}</p>}
        <section className="panel basket"><h2>{t('basket')}</h2>
          {chosen.length ? <ul>{chosen.map(p => <li key={p.id}><span className="grow"><b>{i.of(p)}</b><small className="muted num">{money(p.price * basket[p.id])}</small></span><Qty name={i.of(p)} n={basket[p.id]} max={p.stock} onChange={n => put(p.id, n)} /></li>)}</ul> : <p className="muted">{t('basketEmpty')}</p>}
          <PayWith value={method} onChange={setMethod} />
          <Button busy={act.busy} disabled={!total} onClick={() => act('POST', 'staff/sales', { products: basketItems(basket), method }, t('sold')).then(ok => { if (ok) setBasket({}) })}>{t('takePayment', { n: money(total) })}</Button></section>
      </div>
      <div className="today-cols even"><SellGift /><CheckGift /></div>
      {owner && s.giftCards.length > 0 && <GiftList />}
      <section><h2>{t('soldLately')}</h2>{lately.length ? <ul className="rows">{lately.map(x => <li key={x.id} className="line still"><span className="line-time num"><small>{i.date(x.date, { weekday: 'short', day: 'numeric' })}</small></span><span className="grow"><b>{x.items.map(p => `${i.of(p)}${p.qty > 1 ? ` ×${p.qty}` : ''}`).join(t('comma'))}</b><small>{t(x.method)}{x.barberId && <>{t('comma')}{i.of(s.barbers.find(b => b.id === x.barberId))}</>}</small></span><span className="num">{money(x.amount)}</span>{!x.bookingId && <Button small kind="quiet" busy={act.busy} onClick={() => act('DELETE', 'staff/sales/' + x.id)}><Undo2 size={16} className="flip" />{t('takeBack')}</Button>}</li>)}</ul> : <p className="empty">{t('nothingSold')}</p>}</section>
    </>
  )
}

function SellGift() {
  const i = useI18n(), { t } = i, { s, act } = useStaff(), run = useRun(), [amount, setAmount] = useState(''), [name, setName] = useState(''), [method, setMethod] = useState<PayMethod>('cash'), [card, setCard] = useState<GiftCard | null>(null)
  return (
    <section className="panel stack"><h2>{t('sellGift')}</h2>
      <form className="stack" onSubmit={e => { e.preventDefault(); void run(async () => { setCard((await act('POST', 'staff/gifts', { amount: Number(amount), name, method })).card); setAmount(''); setName('') }) }}>
        <div className="grid2"><Field label={t('amount')} type="number" inputMode="numeric" min={1} value={amount} onChange={e => setAmount(e.target.value)} dir="ltr" /><Field label={t('giftFor')} value={name} onChange={e => setName(e.target.value)} dir="auto" maxLength={60} hint={t('optional')} autoComplete="off" /></div>
        <PayWith value={method} onChange={setMethod} /><div><Button type="submit" busy={run.busy} disabled={!(Number(amount) > 0)}>{t('takePayment', { n: i.money(Number(amount) || 0, s.settings.currency) })}</Button></div></form>
      <AnimatePresence>{card && <motion.div key={card.code} className="gift" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .35, ease }} role="status"><span>{t('giftCard')}{card.name && <>{t('comma')}<bdi>{card.name}</bdi></>}</span><strong dir="ltr">{card.code}</strong><span className="num">{i.money(card.balance, s.settings.currency)}</span><small>{t('giftMade')}</small></motion.div>}</AnimatePresence>
    </section>
  )
}
/** Every card with money on it. One nobody has used yet can be taken back, which also takes its sale off the till. */
function GiftList() {
  const i = useI18n(), { t } = i, { s, act } = useStaff(), [drop, setDrop] = useState<GiftCard | null>(null), money = (n: number) => i.money(n, s.settings.currency)
  const list = s.giftCards.filter(g => g.balance > 0).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return <section><h2>{t('giftCards')}</h2>{list.length ? <ul className="rows">{list.map(g => <li key={g.id} className="line still"><span className="grow"><b dir="ltr" className="num">{g.code}</b><small>{g.name && <><bdi>{g.name}</bdi>{t('comma')}</>}<span className="num">{i.date(g.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>{g.barberId && <>{t('comma')}{i.of(s.barbers.find(b => b.id === g.barberId))}</>}</small></span><span className="num">{money(g.balance)}</span>{g.balance === g.amount && <Button small kind="quiet" onClick={() => setDrop(g)}><Undo2 size={16} className="flip" />{t('takeBack')}</Button>}</li>)}</ul> : <p className="empty">{t('noGifts')}</p>}
    {drop && <Confirm title={`${t('giftCard')} \u2066${drop.code}\u2069`} text={t('removeSure')} yes={t('takeBack')} no={t('keep')} onClose={() => setDrop(null)} onYes={() => act('DELETE', 'owner/gifts/' + drop.id)} />}</section>
}
function CheckGift() {
  const i = useI18n(), { t } = i, { s } = useStaff(), run = useRun(), [code, setCode] = useState(''), [found, setFound] = useState<Pick<GiftCard, 'code' | 'balance' | 'name'> | null>(null)
  return (
    <section className="panel stack"><h2>{t('checkGift')}</h2>
      <form className="stack" onSubmit={e => { e.preventDefault(); setFound(null); void run(async () => setFound(await api('GET', 'staff/gifts/' + encodeURIComponent(code.trim())))) }}><Field label={t('giftCodeLabel')} value={code} onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} className="code-input" dir="ltr" autoComplete="off" maxLength={12} /><div><Button kind="line" type="submit" busy={run.busy} disabled={code.length < 6}>{t('checkGift')}</Button></div></form>
      {found && <p role="status" className="note">{found.name && <><bdi>{found.name}</bdi>{t('comma')}</>}{t('giftLeft', { n: i.money(found.balance, s.settings.currency) })}</p>}
    </section>
  )
}
