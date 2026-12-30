import '../staff/staff.css'
import { Copy, LogOut, MessageCircle, Plus, Tag, Undo2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { addMonths, priceOf, saving, standing } from '../../shared/plans.ts'
import type { AdminShop, AdminState, Plans, ShopKind } from '../../shared/types.ts'
import { normalizePhone } from '../../shared/time.ts'
import { DEMO_PIN } from '../demo/pin.ts'
import { api, getAdmin, setAdmin } from '../lib/api.ts'
import { usePoll } from '../lib/data.tsx'
import { useI18n } from '../lib/i18n.tsx'
import { href, go } from '../lib/router.ts'
import { Mark, Wordmark } from '../logo.tsx'
import { fullUrl } from '../lib/links.ts'
import { whatsappLink } from '../staff/state.tsx'
import { Area, Button, Confirm, Field, LangPicker, Link, Rolling, Select, Sheet, useRun, useToast } from '../ui.tsx'
import { kinds } from './join.tsx'
import { PlanSize, usePlanPrice } from './plan-bits.tsx'

const digits = (v: string) => v.replace(/\D/g, '').slice(0, 12)
export default function Admin() {
  const [signed, setSigned] = useState(!!getAdmin()), out = () => { setAdmin(''); setSigned(false) }
  useEffect(() => { if (__DEMO__) { const f = () => setSigned(!!getAdmin()); addEventListener('demo-admin', f); return () => removeEventListener('demo-admin', f) } }, [])
  return signed ? <Desk onOut={out} /> : <Gate onIn={token => { setAdmin(token); setSigned(true) }} />
}

function Gate({ onIn }: { onIn: (token: string) => void }) {
  const { t } = useI18n(), run = useRun(), [fresh, setFresh] = useState(false), [pin, setPin] = useState(''), [code, setCode] = useState('')
  useEffect(() => { api<{ needsAdmin: boolean }>('GET', 'platform/shops').then(r => setFresh(r.needsAdmin)).catch(() => {}) }, [])
  return (
    <div className="gate"><form className="stack" onSubmit={e => { e.preventDefault(); void run(async () => { try { onIn((await api<{ token: string }>('POST', 'platform/admin/' + (fresh ? 'setup' : 'login'), { pin, setupCode: code })).token) } finally { setPin('') } }) }}>
      <button type="button" className="logo gate-logo" onClick={() => go('shops')}><Wordmark name="Fadeline" size={34} /></button>
      <h1>{t('admin')}</h1><p>{t(fresh ? 'adminSetup' : 'adminLead')}</p>
      <Field label={t('pin')} type="password" inputMode="numeric" autoComplete={fresh ? 'new-password' : 'current-password'} dir="ltr" value={pin} onChange={e => setPin(digits(e.target.value))} hint={!fresh && (__DEMO__ || import.meta.env.DEV) ? t('demoPin', { p: DEMO_PIN }) : fresh ? t('e_pinShort') : undefined} />
      {fresh && <Field label={t('setupCode')} autoComplete="off" value={code} onChange={e => setCode(e.target.value)} />}
      <div className="row between"><LangPicker /><Button type="submit" busy={run.busy} disabled={pin.length < 6}>{t(fresh ? 'createPin' : 'signIn')}</Button></div>
    </form></div>
  )
}

function Desk({ onOut }: { onOut: () => void }) {
  const i = useI18n(), { t } = i, { data, error, refresh } = usePoll(() => api<AdminState>('GET', 'platform/admin/state'), 30_000, []), run = useRun(), toast = useToast()
  const [prices, setPrices] = useState(false), price = usePlanPrice(), [adding, setAdding] = useState(false), [pins, setPins] = useState(false), [asking, setAsking] = useState<{ shop: AdminShop; what: 'paused' | 'remove' | 'invite' | 'paid' | 'unpaid' } | null>(null), [invite, setInvite] = useState<{ shop: string; name: string; code: string } | null>(null)
  useEffect(() => { if (error?.message === 'signIn') onOut() }, [error])
  if (!data) return <div className="splash"><Mark size={72} />{error && <Button onClick={() => void refresh()}>{t('tryAgain')}</Button>}</div>
  const waiting = data.shops.filter(s => s.status === 'waiting'), rest = data.shops.filter(s => s.status !== 'waiting'), live = rest.filter(s => s.status === 'live')
  const how = (s: AdminShop) => s.plan ? standing(s.plan, data.today) : null, plans = data.plans
  // Whoever owes comes first.
  rest.sort((a, b) => Number(how(b) === 'due') - Number(how(a) === 'due'))
  const monthly = live.reduce((n, s) => { const p = s.plan; if (!p || how(s) !== 'paid') return n; return n + (p.per === 'year' ? priceOf(plans, p.id).year / 12 : priceOf(plans, p.id).month) }, 0)
  const next = (s: AdminShop) => i.date(addMonths(s.plan!.until > data.today ? s.plan!.until : data.today, s.plan!.per === 'year' ? 12 : 1), { day: 'numeric', month: 'long', year: 'numeric' })
  const planLine = (s: AdminShop) => s.plan && <small className={how(s) === 'due' ? 'bad num' : 'muted num'}>{t(`plan_${s.plan.id}`)}{t('comma')}{plans.set ? price(plans, s.plan.id, s.plan.per) : t(s.plan.per === 'year' ? 'perYear' : 'perMonth')}{s.plan.until && <>{t('comma')}{t(({ waiting: 'planWaiting', trial: 'trialTo', paid: 'paidTo', due: 'dueSince' } as const)[how(s)!], { d: i.date(s.plan.until, { day: 'numeric', month: 'short', year: 'numeric' }) })}</>}</small>
  const act = (method: string, path: string, body?: object, said?: string) => run(async () => { await api(method, 'platform/admin/shops/' + path, body); await refresh(); if (said) toast(said) })
  const contact = (s: AdminShop, text = '') => { const id = normalizePhone(s.contact.phone, '972'); return id && <a className="btn btn-line btn-small" href={whatsappLink(id, text)} target="_blank" rel="noreferrer"><MessageCircle size={16} />{t('whatsapp')}</a> }
  const facts = (s: AdminShop) => <small className="muted">{[t(`kind_${s.kind}`), t('nBarbers', { n: s.barbers }), t('nBookings', { n: s.bookings })].join(t('comma'))}</small>
  return (
    <div className="admin">
      <header className="top"><Link to="shops" className="logo"><Wordmark name="Fadeline" /></Link><nav><LangPicker /><button type="button" className="icon-btn" aria-label={t('signOut')} onClick={onOut}><LogOut size={19} className="flip" /></button></nav></header>
      <main className="desk-main">
        <header className="desk-head"><h1>{t('admin')}</h1><div className="row"><Button kind={plans.set ? 'line' : 'main'} onClick={() => setPrices(true)}><Tag size={18} />{t('planPrices')}</Button><Button onClick={() => setAdding(true)}><Plus size={18} />{t('addShop')}</Button><Button kind="line" onClick={() => setPins(true)}>{t('changePin')}</Button></div></header>
        {!plans.set && <p className="notice">{t('noPricesYet')}</p>}
        <dl className="tally"><div><dt>{t('liveShops')}</dt><dd><Rolling value={live.length} /></dd></div><div><dt>{t('waitingShops')}</dt><dd><Rolling value={waiting.length} /></dd></div><div><dt>{t('barbersAll')}</dt><dd><Rolling value={live.reduce((n, s) => n + s.barbers, 0)} /></dd></div><div><dt>{t('bookingsAll')}</dt><dd className="num">{i.number(live.reduce((n, s) => n + s.bookings, 0))}</dd></div>{plans.set && <div><dt>{t('plansMonthly')}</dt><dd className="num">{i.money(monthly, plans.currency)}</dd></div>}</dl>
        <section><h2>{t('waitingShops')}</h2>{waiting.length ? <ul className="rows">{waiting.map(s => <li key={s.id} className="admin-shop"><div className="grow"><b>{i.of(s)}</b><small><bdi>{s.contact.name}</bdi>{t('comma')}<bdi dir="ltr">{s.contact.phone}</bdi>{t('comma')}{i.date(s.createdAt.slice(0, 10), { day: 'numeric', month: 'short' })}</small><small className="muted">{t(`kind_${s.kind}`)}</small>{planLine(s)}</div>
          <div className="row"><Button small busy={run.busy} onClick={() => act('PUT', s.id, { status: 'live' }, t('approvedShop', { n: i.of(s) }))}>{t('approve')}</Button><a className="btn btn-line btn-small" href={href('home', { shop: s.id })}>{t('lookAt')}</a>{contact(s)}<Button small kind="quiet" className="bad" onClick={() => setAsking({ shop: s, what: 'remove' })}>{t('remove')}</Button></div></li>)}</ul> : <p className="empty">{t('noneWaiting')}</p>}</section>
        <section><h2>{t('allShops')}</h2><ul className="rows">{rest.map(s => <li key={s.id} className="admin-shop"><div className="grow"><b>{i.of(s)}</b>{s.broken ? <small className="bad">{t('brokenShop')}</small> : facts(s)}{planLine(s)}{!s.hasOwner && !s.broken && <small className="bad">{t('noOwnerYet')}{s.invite && <> <bdi dir="ltr" className="num">{s.invite}</bdi></>}</small>}</div><span className={s.status === 'live' ? 'status' : 'status status-noshow'}>{t(s.status === 'live' ? 'shopLive' : 'shopPaused')}</span>
          <div className="row"><a className="btn btn-line btn-small" href={href('home', { shop: s.id })}>{t('lookAt')}</a>{contact(s, s.status === 'live' ? t('liveText', { n: i.of(s), link: fullUrl('home', { shop: s.id }) }) : '')}{s.plan?.until && plans.set && <Button small kind={how(s) === 'due' ? 'main' : 'line'} onClick={() => setAsking({ shop: s, what: 'paid' })}>{t('gotPaid')}</Button>}{!!s.plan?.payments.length && <Button small kind="quiet" onClick={() => setAsking({ shop: s, what: 'unpaid' })}><Undo2 size={16} className="flip" />{t('undoPaid')}</Button>}<Button small kind="line" onClick={() => setAsking({ shop: s, what: 'invite' })}>{t('newInvite')}</Button>{s.status === 'live' ? <Button small kind="quiet" className="bad" onClick={() => setAsking({ shop: s, what: 'paused' })}>{t('pauseShop')}</Button> : <Button small busy={run.busy} onClick={() => act('PUT', s.id, { status: 'live' }, t('approvedShop', { n: i.of(s) }))}>{t('openAgain')}</Button>}</div></li>)}</ul></section>
        {data.log.length > 0 && <section><h2>{t('adminLog')}</h2><ul className="rows flat admin-log">{data.log.slice(0, 12).map((l, k) => <li key={k}><span className="num muted">{i.date(l.at.slice(0, 10), { day: 'numeric', month: 'short' })}</span> {t(`log_${l.what}`, { n: i.of(data.shops.find(s => s.id === l.shop)) || l.shop })}</li>)}</ul></section>}
      </main>
      {adding && <AddShop onClose={() => setAdding(false)} onDone={(shop, name, code) => { setAdding(false); setInvite({ shop, name, code }); void refresh() }} />}
      {prices && <Prices plans={plans} onClose={() => setPrices(false)} onDone={() => { setPrices(false); void refresh() }} />}
      {asking?.what === 'paid' && asking.shop.plan && <Sheet title={i.of(asking.shop)} onClose={() => setAsking(null)}><p>{t('paidAsk', { n: price(plans, asking.shop.plan.id, asking.shop.plan.per), d: next(asking.shop) })}</p><div className="row end"><Button kind="line" onClick={() => setAsking(null)}>{t('cancel')}</Button><Button busy={run.busy} onClick={() => act('POST', asking.shop.id + '/paid', {}, t('saved')).then(ok => { if (ok) setAsking(null) })}>{t('gotPaid')}</Button></div></Sheet>}
      {pins && <Pins onClose={() => setPins(false)} />}
      {invite && <Invite {...invite} onClose={() => setInvite(null)} />}
      {asking && asking.what !== 'paid' && <Confirm title={i.of(asking.shop)} text={t(({ paused: 'pauseSure', remove: 'removeShopSure', invite: 'inviteSure', unpaid: 'undoPaidSure' } as const)[asking.what])} yes={t(({ paused: 'pauseShop', remove: 'remove', invite: 'newInvite', unpaid: 'undoPaid' } as const)[asking.what])} no={t('keep')} onClose={() => setAsking(null)} onYes={async () => {
        const s = asking.shop
        if (asking.what === 'invite') { const r = await api<{ invite: string }>('POST', `platform/admin/shops/${s.id}/invite`); setInvite({ shop: s.id, name: i.of(s), code: r.invite }) } else if (asking.what === 'unpaid') await api('DELETE', `platform/admin/shops/${s.id}/paid`); else await api(asking.what === 'remove' ? 'DELETE' : 'PUT', 'platform/admin/shops/' + s.id, asking.what === 'remove' ? undefined : { status: 'paused' })
        await refresh()
      }} />}
    </div>
  )
}

/** What each size costs. Everyone sees a change at once; a shop pays it from its next payment. */
function Prices({ plans, onClose, onDone }: { plans: Plans; onClose: () => void; onDone: () => void }) {
  const { t, money } = useI18n(), run = useRun(), toast = useToast(), [list, setList] = useState(plans.list.map(p => ({ ...p, month: String(p.month), year: String(p.year) }))), [f, setF] = useState({ currency: plans.currency, trialDays: String(plans.trialDays), how: plans.how })
  const num = (k: number, per: 'month' | 'year') => <Field label={t(per === 'year' ? 'perYear' : 'perMonth')} type="number" inputMode="numeric" min={1} step={1} required dir="ltr" value={list[k][per]} onChange={e => setList(l => l.map((x, n) => n === k ? { ...x, [per]: e.target.value } : x))} />
  return <Sheet wide title={t('planPrices')} onClose={onClose}><form className="stack" onSubmit={e => { e.preventDefault(); void run(async () => { await api('PUT', 'platform/admin/plans', { ...f, trialDays: Number(f.trialDays), list: list.map(p => ({ ...p, month: Number(p.month), year: Number(p.year) })) }); toast(t('saved')); onDone() }) }}>
    {!plans.set && <p className="notice">{t('suggestedPrices')}</p>}
    {list.map((p, k) => { const keep = saving({ month: Number(p.month), year: Number(p.year) }); return <fieldset key={p.id} className="plan-set"><legend>{t(`plan_${p.id}`)} <span className="muted">(<PlanSize p={plans.list[k]} />)</span></legend><div className="grid2">{num(k, 'month')}{num(k, 'year')}</div>{keep > 0 && <small className="muted num">{t('youSave', { n: money(keep, f.currency) })}</small>}</fieldset> })}
    <div className="grid2"><Field label={t('trialDays')} type="number" inputMode="numeric" min={0} max={365} required dir="ltr" value={f.trialDays} onChange={e => setF({ ...f, trialDays: e.target.value })} /><Field label={t('currency')} maxLength={4} required dir="ltr" value={f.currency} onChange={e => setF({ ...f, currency: e.target.value })} /></div>
    <Area label={t('howToPay')} hint={t('howToPayHint')} max={300} auto value={f.how} onChange={how => setF({ ...f, how })} />
    <div className="row end"><Button type="submit" busy={run.busy}>{t('save')}</Button></div></form></Sheet>
}

function AddShop({ onClose, onDone }: { onClose: () => void; onDone: (shop: string, name: string, code: string) => void }) {
  const { t, lang } = useI18n(), run = useRun(), [kind, setKind] = useState<ShopKind>('shop'), [f, setF] = useState({ name: '', area: '', barber: '', phone: '' }), field = (k: keyof typeof f) => ({ value: f[k], required: k !== 'area', onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }) })
  return <Sheet title={t('addShop')} onClose={onClose}><form className="stack" onSubmit={e => { e.preventDefault(); void run(async () => { const r = await api<{ shop: string; invite: string }>('POST', 'platform/admin/shops', { ...f, kind, lang }); onDone(r.shop, f.name, r.invite) }) }}>
    <Select label={t('whatAreYou')} value={kind} onChange={v => setKind(v as ShopKind)} options={kinds.map(k => ({ value: k, label: t(`kind_${k}`) }))} /><Field label={t('shopName')} {...field('name')} dir="auto" maxLength={40} /><Field label={t('areaLabel')} {...field('area')} dir="auto" maxLength={40} /><Field label={t('firstBarber')} {...field('barber')} dir="auto" maxLength={40} /><Field label={t('phone')} {...field('phone')} type="tel" dir="ltr" />
    <div className="row end"><Button type="submit" busy={run.busy}>{t('addShop')}</Button></div></form></Sheet>
}

/** The link and code an owner needs to make their own PIN. */
function Invite({ shop, name, code, onClose }: { shop: string; name: string; code: string; onClose: () => void }) {
  const { t } = useI18n(), run = useRun(), toast = useToast(), link = fullUrl('staff', { shop }), text = t('inviteText', { n: name, link, code })
  return <Sheet title={t('inviteTitle')} onClose={onClose}><p>{t('inviteLead')}</p><div className="invite"><span dir="ltr">{link}</span><strong dir="ltr">{code}</strong></div><div className="row end"><a className="btn btn-line" href={whatsappLink('', text)} target="_blank" rel="noreferrer"><MessageCircle size={18} />{t('whatsapp')}</a><Button onClick={() => run(async () => { await navigator.clipboard.writeText(text); toast(t('copied')) })}><Copy size={18} />{t('copy')}</Button></div></Sheet>
}
function Pins({ onClose }: { onClose: () => void }) {
  const { t } = useI18n(), run = useRun(), toast = useToast(), [current, setCurrent] = useState(''), [pin, setPin] = useState('')
  return <Sheet title={t('changePin')} onClose={onClose}><form className="stack" onSubmit={e => { e.preventDefault(); void run(async () => { setAdmin((await api<{ token: string }>('PUT', 'platform/admin/pin', { current, pin })).token); toast(t('pinChanged')); onClose() }) }}><Field label={t('currentPin')} type="password" inputMode="numeric" autoComplete="current-password" dir="ltr" value={current} onChange={e => setCurrent(digits(e.target.value))} /><Field label={t('newPin')} type="password" inputMode="numeric" autoComplete="new-password" dir="ltr" value={pin} onChange={e => setPin(digits(e.target.value))} /><div className="row end"><Button type="submit" busy={run.busy} disabled={current.length < 6 || pin.length < 6}>{t('changePin')}</Button></div></form></Sheet>
}
