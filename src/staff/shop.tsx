import { ArrowLeft, ArrowRight, Copy, LocateFixed, Pencil, Plus, Printer, Trash2, Tv } from 'lucide-react'
import { useState } from 'react'
import { arts, onWall } from '../../shared/cuts.ts'
import { langs } from '../../shared/lang.ts'
import type { Lang, Package, Product, Service, Settings, StaffBarber, Style, TemplateKey } from '../../shared/types.ts'
import { api, setToken } from '../lib/api.ts'
import { useInnerSwipe } from '../lib/drag.ts'
import { useI18n, type Word } from '../lib/i18n.tsx'
import { Area, Button, Confirm, CutPic, Face, Field, ProductPic, Segments, Select, Sheet, Toggle, useRun, useToast } from '../ui.tsx'
import { tileOf } from '../heads.ts'
import { Mark, Wordmark } from '../logo.tsx'
import { go, handoff } from '../lib/router.ts'
import { PackageLine } from '../customer/weddings.tsx'
import { whereAmI } from '../platform/shops.tsx'
import { Stars } from '../customer/home.tsx'
import { In3, PhotoPick, readPhoto, textsOf, type Texts } from './bits.tsx'
import { CopyData } from './copy.tsx'
import { Hours } from './hours.tsx'
import { Links, Sources } from './links.tsx'
import { bookingUrl, urlFrom } from '../lib/links.ts'
import { Qr } from './qr.tsx'
import { PerPick, PlanChoices, usePlanPrice } from '../platform/plan-bits.tsx'
import { useAct, useStaff } from './state.tsx'

const tabs = ['tabCuts', 'tabServices', 'tabProducts', 'tabTeam', 'tabHours', 'tabPackages', 'tabReviews', 'tabPhotos', 'tabSettings', 'tabShare', 'tabPlan'] as const
export function Shop() {
  const { t } = useI18n(), { s } = useStaff(), mine = tabs.filter(x => x !== 'tabPlan' || s.plan), [tab, setTab] = useState<typeof tabs[number]>(() => mine.find(x => x === handoff.code) ?? 'tabCuts')
  // A swipe goes through these tabs first, and past the ends to the pages around them.
  useInnerSwipe(way => { const to = mine[mine.indexOf(tab) + way]; if (to) setTab(to); return !!to })
  const Tab = { tabCuts: Cuts, tabServices: Services, tabProducts: Products, tabTeam: Team, tabHours: Hours, tabPackages: Packages, tabReviews: Reviews, tabPhotos: Photos, tabSettings: SettingsForm, tabShare: Share, tabPlan: PlanTab }[tab]
  return <><header className="desk-head"><h1>{t('shop')}</h1></header><Segments label={t('shop')} value={tab} onChange={setTab} options={mine.map(value => ({ value, label: t(value) }))} /><div className="tab" key={tab}><Tab /></div></>
}

function Cuts() {
  const i = useI18n(), { t } = i, { s } = useStaff(), act = useAct(), [edit, setEdit] = useState<string>(''), wall = onWall(s.styles, s.services)
  return <><p className="muted">{t('emptyShowsEnglish')}</p><ul className="wall edit">{s.styles.map((x, k) => <li key={x.id} className={wall.includes(x) ? '' : 'off'}><button type="button" className="tile" style={{ background: tileOf(x.art) }} onClick={() => setEdit(x.id)}>{wall.includes(x) && <b className="tile-no num">{wall.indexOf(x) + 1}</b>}<CutPic cut={x} /><span className="tile-name"><span>{i.of(x)}</span></span></button><span className="wall-move"><button type="button" className="icon-btn" disabled={!k || act.busy} aria-label={`${t('earlierOnWall')}: ${i.of(x)}`} onClick={() => act('PUT', 'owner/styles/' + x.id, { position: k - 1 })}><ArrowLeft size={18} className="flip" /></button><small className="muted">{!wall.includes(x) && t('hidden')}</small><button type="button" className="icon-btn" disabled={k === s.styles.length - 1 || act.busy} aria-label={`${t('laterOnWall')}: ${i.of(x)}`} onClick={() => act('PUT', 'owner/styles/' + x.id, { position: k + 1 })}><ArrowRight size={18} className="flip" /></button></span></li>)}</ul><Button kind="line" onClick={() => setEdit('new')}><Plus size={18} />{t('addCut')}</Button>{edit && <CutSheet key={edit} x={s.styles.find(x => x.id === edit) ?? null} onClose={() => setEdit('')} />}</>
}
function CutSheet({ x, onClose }: { x: Style | null; onClose: () => void }) {
  const i = useI18n(), { t } = i, { s, act } = useStaff(), run = useRun(), upload = useRun(), [sure, setSure] = useState(false), [names, setNames] = useState(textsOf(x, 'name')), [f, setF] = useState({ art: x?.art ?? 'fade', photo: x?.photo ?? '', serviceId: x?.serviceId ?? s.services[0]?.id ?? '', active: x?.active ?? true })
  return <Sheet wide title={x ? i.of(x) : t('addCut')} onClose={onClose}><form className="stack" onSubmit={e => { e.preventDefault(); void run(async () => { await act('PUT', 'owner/styles/' + (x?.id ?? 'new'), { ...names, ...f }, t('saved')); onClose() }) }}>
    <In3 label={t('name')} k="name" value={names} onChange={setNames} required max={40} />
    {f.photo ? <div className="row"><img src={f.photo} alt="" className="photo-now" /><Button kind="quiet" onClick={() => setF({ ...f, photo: '' })}>{t('remove')}</Button></div>
      : <fieldset><legend>{t('drawing')}</legend><div className="arts">{arts.map((a, k) => <button key={a} type="button" aria-pressed={f.art === a} aria-label={`${t('drawing')} ${k + 1}`} style={{ background: tileOf(a) }} onClick={() => setF({ ...f, art: a })}><CutPic cut={{ art: a }} /></button>)}</div></fieldset>}
    <div><PhotoPick label={t('uploadPhoto')} busy={upload.busy} onFile={file => void upload(async () => { const photo = await readPhoto(file, 700); setF(v => ({ ...v, photo })) })} /></div>
    <Select label={t('booksService')} value={f.serviceId} onChange={serviceId => setF({ ...f, serviceId })} options={s.services.map(x => ({ value: x.id, label: i.of(x) }))} /><Toggle label={t('active')} on={f.active} onChange={active => setF({ ...f, active })} />
    <div className="row between">{x ? <Button kind="quiet" className="bad" onClick={() => setSure(true)}><Trash2 size={16} />{t('remove')}</Button> : <span />}<Button type="submit" busy={run.busy || upload.busy}>{t('save')}</Button></div></form>
    {sure && x && <Confirm title={i.of(x)} text={t('removeSure')} yes={t('remove')} no={t('keep')} onClose={() => setSure(false)} onYes={async () => { await act('DELETE', 'owner/styles/' + x.id); onClose() }} />}</Sheet>
}

function Products() {
  const i = useI18n(), { t } = i, { s } = useStaff(), [edit, setEdit] = useState<Product | 'new' | null>(null)
  return <>{s.products.length ? <ul className="rows">{s.products.map((p, k) => <li key={p.id}><button type="button" className="line" onClick={() => setEdit(p)}><span className="thumb-pic"><ProductPic photo={p.photo} n={k} /></span><span className="grow"><b>{i.of(p)}</b><small className="num">{p.stock ? t('leftN', { n: p.stock }) : t('soldOut')}</small></span>{!p.active ? <span className="status status-cancelled">{t('hidden')}</span> : p.stock <= p.lowAt && <span className="status status-noshow">{t(p.stock ? 'lowStock' : 'soldOut')}</span>}<span className="num">{i.money(p.price, s.settings.currency)}</span><Pencil size={16} className="soft-icon" /></button></li>)}</ul> : <p className="empty">{t('noProducts')}</p>}<Button kind="line" onClick={() => setEdit('new')}><Plus size={18} />{t('addProduct')}</Button>{edit && <ProductSheet p={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}</>
}
function ProductSheet({ p, onClose }: { p: Product | null; onClose: () => void }) {
  const i = useI18n(), { t } = i, { act } = useStaff(), run = useRun(), upload = useRun(), [sure, setSure] = useState(false), [names, setNames] = useState(textsOf(p, 'name')), [photo, setPhoto] = useState(p?.photo ?? ''), [active, setActive] = useState(p?.active ?? true), [f, setF] = useState({ price: String(p?.price ?? ''), cost: String(p?.cost ?? ''), stock: '', lowAt: String(p?.lowAt ?? 2) })
  const num = (k: keyof typeof f, label: Word, min?: number) => <Field label={t(label)} type="number" inputMode="numeric" min={min} dir="ltr" value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} />
  return <Sheet wide title={p ? i.of(p) : t('addProduct')} onClose={onClose}><form className="stack" onSubmit={e => { e.preventDefault(); void run(async () => { await act('PUT', 'owner/products/' + (p?.id ?? 'new'), { ...names, photo, active, price: Number(f.price), cost: Number(f.cost), lowAt: Number(f.lowAt), [p ? 'addStock' : 'stock']: Number(f.stock) || 0 }, t('saved')); onClose() }) }}>
    <In3 label={t('name')} k="name" value={names} onChange={setNames} required max={60} />
    <div className="grid2">{num('price', 'price', 0)}{num('cost', 'costLabel', 0)}<Field label={p ? `${t('addStock')} (${t('leftN', { n: p.stock })})` : t('stock')} type="number" inputMode="numeric" min={p ? undefined : 0} dir="ltr" placeholder="0" value={f.stock} onChange={e => setF({ ...f, stock: e.target.value })} />{num('lowAt', 'lowAt', 0)}</div>
    <div className="row">{photo && <><img src={photo} alt="" className="photo-now" /><Button kind="quiet" onClick={() => setPhoto('')}>{t('remove')}</Button></>}<PhotoPick label={t('uploadPhoto')} busy={upload.busy} onFile={file => void upload(async () => setPhoto(await readPhoto(file, 700)))} /></div>
    <Toggle label={t('active')} on={active} onChange={setActive} />
    <div className="row between">{p ? <Button kind="quiet" className="bad" onClick={() => setSure(true)}><Trash2 size={16} />{t('remove')}</Button> : <span />}<Button type="submit" busy={run.busy || upload.busy}>{t('save')}</Button></div></form>
    {sure && p && <Confirm title={i.of(p)} text={t('removeSure')} yes={t('remove')} no={t('keep')} onClose={() => setSure(false)} onYes={async () => { await act('DELETE', 'owner/products/' + p.id); onClose() }} />}</Sheet>
}

/** What the shop pays for being here. Moving to another size counts from the next payment. */
export function useStanding() {
  const i = useI18n(), { t } = i, { s } = useStaff(), p = s.plan, d = p?.until ? i.date(p.until, { day: 'numeric', month: 'long', year: 'numeric' }) : ''
  return p ? t(({ waiting: 'planWaiting', trial: 'planTrial', paid: 'planPaid', due: 'planDue' } as const)[p.standing], { d }) : ''
}
function PlanTab() {
  const { t } = useI18n(), { s } = useStaff(), p = s.plan!, act = useAct(), said = useStanding(), price = usePlanPrice(), [id, setId] = useState(p.id), [per, setPer] = useState(p.per), all = { currency: p.currency, list: p.plans }
  return <><p className={p.standing === 'due' ? 'notice' : 'lead'}>{said}</p>
    <dl className="move-lines"><dt>{t('yourPlan')}</dt><dd><b>{t(`plan_${p.id}`)}</b>{t('comma')}<span className="num">{price(all, p.id, p.per)}</span></dd>{p.how && <><dt>{t('howToPay')}</dt><dd><bdi className="pre">{p.how}</bdi></dd></>}</dl>
    <h2>{t('changePlan')}</h2>{p.price > 0 && <PerPick value={per} onChange={setPer} />}<PlanChoices plans={all} value={id} per={per} onPick={setId} /><p className="muted">{t('changePlanHint')}</p>
    <Button busy={act.busy} disabled={id === p.id && per === p.per} onClick={() => act('PUT', 'owner/plan', { plan: id, per }, t('saved'))}>{t('save')}</Button></>
}

function Services() {
  const i = useI18n(), { t } = i, { s } = useStaff(), [edit, setEdit] = useState<Service | 'new' | null>(null)
  return <><ul className="rows">{s.services.map(x => <li key={x.id}><button type="button" className="line" onClick={() => setEdit(x)}><span className="grow"><b>{i.of(x)}</b><small className="num">{t('min', { n: x.duration })}</small></span>{!x.active && <span className="status status-cancelled">{t('hidden')}</span>}<span className="num">{i.money(x.price, s.settings.currency)}</span><Pencil size={16} className="soft-icon" /></button></li>)}</ul><Button kind="line" onClick={() => setEdit('new')}><Plus size={18} />{t('addService')}</Button>{edit && <ServiceSheet x={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}</>
}
export function ServiceSheet({ x, onClose }: { x: Service | null; onClose: () => void }) {
  const { t } = useI18n(), { act } = useStaff(), run = useRun(), [sure, setSure] = useState(false), [names, setNames] = useState(textsOf(x, 'name')), [f, setF] = useState({ duration: String(x?.duration ?? 30), price: String(x?.price ?? ''), active: x?.active ?? true, visits: String(x?.pack?.visits ?? 5), packPrice: String(x?.pack?.price ?? '') }), [pack, setPack] = useState(!!x?.pack), i = useI18n(), { s } = useStaff()
  const set = (k: 'duration' | 'price' | 'visits' | 'packPrice') => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  return <Sheet title={x ? x.name : t('addService')} onClose={onClose}><form className="stack" onSubmit={e => { e.preventDefault(); void run(async () => { await act('PUT', 'owner/services/' + (x?.id ?? 'new'), { ...names, active: f.active, duration: Number(f.duration), price: Number(f.price), pack: pack ? { visits: Number(f.visits), price: Number(f.packPrice) } : null }, t('saved')); onClose() }) }}>
    <In3 label={t('name')} k="name" value={names} onChange={setNames} required max={60} /><div className="grid2"><Field label={t('minutesLabel')} type="number" min={5} max={480} step={5} value={f.duration} onChange={set('duration')} required dir="ltr" /><Field label={t('price')} type="number" min={0} value={f.price} onChange={set('price')} required dir="ltr" /></div>
    <Toggle label={t('packOn')} on={pack} onChange={setPack} />{pack && <div className="stack"><div className="grid2"><Field label={t('packVisits')} type="number" min={2} max={20} value={f.visits} onChange={set('visits')} required dir="ltr" /><Field label={t('packPrice')} type="number" min={Number(f.visits) || 2} value={f.packPrice} onChange={set('packPrice')} required dir="ltr" /></div><p className="muted">{Number(f.packPrice) > 0 && Number(f.visits) > 1 && <>{t('packEach', { n: i.money(Math.round(Number(f.packPrice) / Number(f.visits)), s.settings.currency), m: i.money(Number(f.price) || 0, s.settings.currency) })} </>}{t('packHint')}</p></div>}
    <Toggle label={t('active')} on={f.active} onChange={active => setF({ ...f, active })} /><div className="row between">{x ? <Button kind="quiet" className="bad" onClick={() => setSure(true)}><Trash2 size={16} />{t('remove')}</Button> : <span />}<Button type="submit" busy={run.busy}>{t('save')}</Button></div></form>
    {sure && x && <Confirm title={x.name} text={t('removeSure')} yes={t('remove')} no={t('keep')} onClose={() => setSure(false)} onYes={async () => { await act('DELETE', 'owner/services/' + x.id); onClose() }} />}</Sheet>
}

function Team() {
  const i = useI18n(), { t } = i, { s } = useStaff(), [edit, setEdit] = useState<StaffBarber | 'new' | null>(null)
  return <><ul className="rows">{s.barbers.map(b => <li key={b.id}><button type="button" className="line" onClick={() => setEdit(b)}><Face name={i.of(b)} photo={b.photo} size={48} /><span className="grow"><b>{i.of(b)}</b><small>{i.text(b, 'specialty')}</small></span>{!b.active ? <span className="status status-cancelled">{t('hidden')}</span> : <span className={b.hasPin ? 'status' : 'status status-noshow'}>{t(b.hasPin ? 'hasPin' : 'noPin')}</span>}<Pencil size={16} className="soft-icon" /></button></li>)}</ul><Button kind="line" onClick={() => setEdit('new')}><Plus size={18} />{t('addBarber')}</Button>{edit && <BarberSheet b={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}</>
}
export function BarberSheet({ b, onClose, onSaved }: { b: StaffBarber | null; onClose: () => void; onSaved?: () => Promise<unknown> }) {
  const i = useI18n(), { t } = i, { s, act } = useStaff(), run = useRun(), upload = useRun()
  const [names, setNames] = useState(textsOf(b, 'name', 'specialty', 'bio')), [f, setF] = useState({ commission: String(b?.commission ?? 50), pin: '', goal: String(b?.goal ?? '') }), [photo, setPhoto] = useState(b?.photo ?? ''), [active, setActive] = useState(b?.active ?? true), [may, setMay] = useState({ ownsHours: b?.ownsHours ?? true, anyHours: b?.anyHours ?? false, weddings: b?.weddings ?? false }), [ids, setIds] = useState<string[] | null>(b?.serviceIds ?? null)
  const [own, setOwn] = useState<Record<string, { price: string; duration: string }>>(() => Object.fromEntries(s.services.map(x => [x.id, { price: String(b?.own?.[x.id]?.price ?? ''), duration: String(b?.own?.[x.id]?.duration ?? '') }]))), theirs = s.services.filter(x => !ids || ids.includes(x.id)), filled = (v: string) => v.trim() ? Number(v) : undefined
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  return <Sheet wide title={b ? i.of(b) : t('addBarber')} onClose={onClose}><form className="stack" onSubmit={e => { e.preventDefault(); void run(async () => { await act('PUT', 'owner/barbers/' + (b?.id ?? 'new'), { ...f, ...names, commission: Number(f.commission), goal: Number(f.goal) || 0, photo, active, ...may, serviceIds: ids, own: Object.fromEntries(Object.entries(own).map(([id, v]) => [id, { price: filled(v.price), duration: filled(v.duration) }])) }, t('saved')); await onSaved?.(); onClose() }) }}>
    <div className="row"><Face name={names.name || '?'} photo={photo} size={72} /><PhotoPick label={t('uploadPhoto')} busy={upload.busy} onFile={file => void upload(async () => setPhoto(await readPhoto(file, 600)))} />{photo && <Button kind="quiet" onClick={() => setPhoto('')}>{t('remove')}</Button>}</div>
    <In3 label={t('name')} k="name" value={names} onChange={setNames} required max={40} /><In3 label={t('specialty')} k="specialty" value={names} onChange={setNames} max={60} /><In3 label={t('bio')} k="bio" value={names} onChange={setNames} max={400} long />
    <div className="grid2"><Field label={t('commission')} type="number" min={0} max={100} value={f.commission} onChange={set('commission')} dir="ltr" /><Field label={t('newPin')} type="password" inputMode="numeric" autoComplete="new-password" value={f.pin} onChange={e => setF({ ...f, pin: e.target.value.replace(/\D/g, '').slice(0, 12) })} dir="ltr" hint={b?.hasPin ? t('hasPin') : t('noPin')} /></div>
    <Field label={t('goalMonth')} hint={t('goalHint')} type="number" inputMode="numeric" min={0} max={1000000} value={f.goal} onChange={set('goal')} dir="ltr" />
    <Toggle label={t('working')} on={active} onChange={setActive} />
    <Toggle label={t('doesAll')} on={!ids} onChange={v => setIds(v ? null : s.services.map(x => x.id))} />{ids && <div className="row chips">{s.services.map(x => <button key={x.id} type="button" className="chip" aria-pressed={ids.includes(x.id)} onClick={() => setIds(ids.includes(x.id) ? ids.filter(y => y !== x.id) : [...ids, x.id])}>{i.of(x)}</button>)}</div>}
    {theirs.length > 0 && <details className="own-work" open={!!b?.own && Object.keys(b.own).length > 0}><summary>{t('ownWork')}</summary><p className="muted">{t('ownWorkHint')}</p><ul>{theirs.map(x => { const put = (k: 'price' | 'duration') => (e: { target: { value: string } }) => setOwn({ ...own, [x.id]: { ...own[x.id], [k]: e.target.value } }), n = i.of(x); return (
      <li key={x.id}><b>{n}</b><label><small>{t('price')} <bdi>{s.settings.currency}</bdi><span className="sr">{t('comma')}{n}</span></small><input type="number" inputMode="numeric" min={0} max={100000} dir="ltr" placeholder={String(x.price)} value={own[x.id].price} onChange={put('price')} /></label><label><small>{t('minutesLabel')}<span className="sr">{t('comma')}{n}</span></small><input type="number" inputMode="numeric" min={5} max={480} step={5} dir="ltr" placeholder={String(x.duration)} value={own[x.id].duration} onChange={put('duration')} /></label></li>) })}</ul></details>}
    <Toggle label={t('mayOwnHours')} on={may.ownsHours} onChange={ownsHours => setMay({ ...may, ownsHours })} /><Toggle label={t('mayAnyHours')} on={may.anyHours} onChange={anyHours => setMay({ ...may, anyHours })} /><Toggle label={t('doesWeddings')} on={may.weddings} onChange={weddings => setMay({ ...may, weddings })} />
    <div className="row end sticky"><Button type="submit" busy={run.busy || upload.busy}>{t('save')}</Button></div></form></Sheet>
}

function Packages() {
  const i = useI18n(), { t } = i, { s } = useStaff(), [edit, setEdit] = useState<Package | 'new' | null>(null)
  return <><p className="muted">{t('packagesLead')}</p>{s.packages.length ? <ul className="rows">{s.packages.map(p => <li key={p.id}><button type="button" className="line" onClick={() => setEdit(p)}><span className="grow"><b>{i.of(p)}</b><PackageLine p={p} currency={s.settings.currency} /></span>{!p.active && <span className="status status-cancelled">{t('hidden')}</span>}<span className="num">{i.money(p.price, s.settings.currency)}</span><Pencil size={16} className="soft-icon" /></button></li>)}</ul> : <p className="empty">{t('noPackages')}</p>}<Button kind="line" onClick={() => setEdit('new')}><Plus size={18} />{t('addPackage')}</Button>{!s.barbers.some(b => b.active && b.weddings) && s.packages.length > 0 && <p className="notice">{t('noWeddingBarber')}</p>}{edit && <PackageSheet p={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}</>
}
const amounts = ['price', 'people', 'extra', 'minutes', 'extraMinutes', 'travel', 'deposit'] as const, amountWords: Record<typeof amounts[number], Word> = { price: 'price', people: 'peopleIn', extra: 'priceMore', minutes: 'minutesLabel', extraMinutes: 'minutesMore', travel: 'travelCost', deposit: 'deposit' }
function PackageSheet({ p, onClose }: { p: Package | null; onClose: () => void }) {
  const i = useI18n(), { t } = i, { act } = useStaff(), run = useRun(), [sure, setSure] = useState(false), [names, setNames] = useState(textsOf(p, 'name', 'text')), [place, setPlace] = useState<Package['place']>(p?.place ?? 'shop'), [active, setActive] = useState(p?.active ?? true)
  const [f, setF] = useState(() => Object.fromEntries(amounts.map(k => [k, String(p?.[k] ?? { price: '', people: 1, extra: 0, minutes: 60, extraMinutes: 30, travel: 0, deposit: 0 }[k])])) as Record<typeof amounts[number], string>)
  return <Sheet wide title={p ? i.of(p) : t('addPackage')} onClose={onClose}><form className="stack" onSubmit={e => { e.preventDefault(); void run(async () => { await act('PUT', 'owner/packages/' + (p?.id ?? 'new'), { ...names, ...Object.fromEntries(amounts.map(k => [k, Number(f[k]) || 0])), place, active }, t('saved')); onClose() }) }}>
    <In3 label={t('name')} k="name" value={names} onChange={setNames} required max={60} /><In3 label={t('whatsIn')} k="text" value={names} onChange={setNames} max={300} long />
    <div><Segments label={t('whereWho')} value={place} onChange={setPlace} options={[{ value: 'shop', label: t('atShop') }, { value: 'away', label: t('atHome') }, { value: 'both', label: t('bothPlaces') }]} /></div>
    <div className="grid2">{amounts.filter(k => k !== 'travel' || place !== 'shop').map(k => <Field key={k} label={t(amountWords[k])} type="number" inputMode="numeric" min={k === 'people' ? 1 : k === 'minutes' ? 10 : 0} dir="ltr" required value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} />)}</div>
    <Toggle label={t('active')} on={active} onChange={setActive} />
    <div className="row between">{p ? <Button kind="quiet" className="bad" onClick={() => setSure(true)}><Trash2 size={16} />{t('remove')}</Button> : <span />}<Button type="submit" busy={run.busy}>{t('save')}</Button></div></form>
    {sure && p && <Confirm title={i.of(p)} text={t('removeSure')} yes={t('remove')} no={t('keep')} onClose={() => setSure(false)} onYes={async () => { await act('DELETE', 'owner/packages/' + p.id); onClose() }} />}</Sheet>
}

function Reviews() {
  const i = useI18n(), { t } = i, { s } = useStaff(), act = useAct(), list = [...s.reviews].sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending') || b.createdAt.localeCompare(a.createdAt))
  if (!list.length) return <p className="empty">{t('noReviews')}</p>
  return <ul className="rows">{list.map(r => <li key={r.id} className="msg"><div className="msg-top"><Stars n={r.rating} /><b><bdi>{r.name}</bdi></b><small className="muted grow">{t('with', { n: i.of(s.barbers.find(b => b.id === r.barberId)) })}</small><span className={`status ${r.status === 'pending' ? 'status-noshow' : r.status === 'hidden' ? 'status-cancelled' : ''}`}>{t(r.status)}</span></div>{r.text && <p><bdi>{r.text}</bdi></p>}<div className="row">{r.status !== 'shown' && <Button small busy={act.busy} onClick={() => act('PUT', 'owner/reviews/' + r.id, { status: 'shown' })}>{t('show')}</Button>}{r.status !== 'hidden' && <Button small kind="line" busy={act.busy} onClick={() => act('PUT', 'owner/reviews/' + r.id, { status: 'hidden' })}>{t('hide')}</Button>}</div></li>)}</ul>
}

function Photos() {
  const { t } = useI18n(), { s, act: raw } = useStaff(), run = useRun(), [gone, setGone] = useState('')
  return <div className="stack"><div><PhotoPick label={t('uploadPhoto')} busy={run.busy} onFile={f => void run(async () => raw('POST', 'owner/photos', { image: await readPhoto(f, 1200) }))} /></div>{s.photos.length ? <ul className="photos edit">{s.photos.map(p => <li key={p.id}><img src={p.image} alt={t('photo')} loading="lazy" /><button type="button" className="icon-btn" aria-label={t('remove')} onClick={() => setGone(p.id)}><Trash2 size={18} /></button></li>)}</ul> : <p className="empty">{t('noPhotos')}</p>}{gone && <Confirm title={t('photo')} text={t('removeSure')} yes={t('remove')} no={t('keep')} onClose={() => setGone('')} onYes={() => raw('DELETE', 'owner/photos/' + gone)} />}</div>
}

type TextKey = 'phone' | 'whatsapp' | 'instagram' | 'mapsUrl' | 'currency' | 'timezone' | 'countryCode' | 'bookingUrl' | 'depositLink' | 'googleReview'
type NumKey = 'slotMinutes' | 'leadMinutes' | 'daysAhead' | 'cancelHours' | 'maxActivePerPhone' | 'loyaltyEvery' | 'remindHours' | 'againWeeks' | 'backWeeks' | 'depositAsk' | 'friendOff'
const kinds: TemplateKey[] = ['confirm', 'reminder', 'moved', 'cancelled', 'waitlist', 'queue', 'offer', 'broadcast']
function SettingsForm() {
  const { t } = useI18n(), { s } = useStaff(), act = useAct(), [f, setF] = useState<Settings>(s.settings), [lang, setLang] = useState<Lang>('en'), { hours: _, dates: _d, quiet: _q, ...body } = f, place = useRun()
  const text = (k: TextKey, label: Word) => <Field key={k} label={t(label)} value={f[k]} dir="ltr" onChange={e => setF({ ...f, [k]: e.target.value })} />
  const num = (k: NumKey, label: Word) => <Field key={k} label={t(label)} type="number" min={0} dir="ltr" value={String(f[k] ?? 0)} onChange={e => setF({ ...f, [k]: Number(e.target.value) })} />
  const box = ({ en: 'templates', ar: 'templatesAr', he: 'templatesHe' } as const)[lang], in3 = (k: 'shopName' | 'address' | 'about' | 'area' | 'depositHow', label: Word) => <In3 label={t(label)} k={k} value={f as unknown as Texts} onChange={v => setF(v as unknown as Settings)} required={k === 'shopName'} />
  return <><form className="stack settings" onSubmit={e => { e.preventDefault(); void act('PUT', 'owner/settings', body, t('saved')) }}>
    <section className="stack"><h2>{t('shopDetails')}</h2>{in3('shopName', 'shopName')}{in3('area', 'areaLabel')}{in3('address', 'address')}{in3('about', 'aboutLine')}<p className="muted">{t('emptyShowsEnglish')}</p><div className="grid2">{text('phone', 'phone')}{text('whatsapp', 'whatsappNo')}{text('mapsUrl', 'mapsUrl')}{text('instagram', 'instagram')}{text('bookingUrl', 'link')}{text('currency', 'currency')}{text('countryCode', 'countryCode')}{text('timezone', 'timezone')}</div>
      <div className="row"><Button kind="line" busy={place.busy} onClick={() => place(async () => { const p = await whereAmI(); setF(v => ({ ...v, lat: Math.round(p.lat * 1e4) / 1e4, lng: Math.round(p.lng * 1e4) / 1e4 })) })}><LocateFixed size={18} />{t('setSpot')}</Button><span className="muted" role="status">{f.lat !== null ? <>{t('spotSet')} <bdi dir="ltr" className="num">{f.lat}, {f.lng}</bdi></> : t('spotHint')}</span>{f.lat !== null && <Button kind="quiet" onClick={() => setF({ ...f, lat: null, lng: null })}>{t('remove')}</Button>}</div></section>
    <section className="stack"><h2>{t('rules')}</h2><div className="grid2">{num('slotMinutes', 'slotMinutes')}{num('leadMinutes', 'leadMinutes')}{num('daysAhead', 'daysAhead')}{num('cancelHours', 'cancelHours')}{num('maxActivePerPhone', 'maxActive')}{num('loyaltyEvery', 'loyaltyEvery')}{num('remindHours', 'remindHours')}</div><Toggle label={t('queueOnLabel')} on={f.queueOn} onChange={queueOn => setF({ ...f, queueOn })} /><Toggle label={t('autoConfirm')} on={f.autoConfirm} onChange={autoConfirm => setF({ ...f, autoConfirm })} /></section>
    <section className="stack"><h2>{t('afterVisit')}</h2><p className="muted">{t('afterVisitHint')}</p><div className="grid2">{num('againWeeks', 'againWeeks')}{num('backWeeks', 'backWeeks')}</div>{text('googleReview', 'googleReviewLabel')}<p className="muted">{t('googleReviewHint')}</p></section>
    <section className="stack"><h2>{t('friendTitle')}</h2><p className="muted">{t('friendHint')}</p><div className="grid2">{num('friendOff', 'friendOffLabel')}</div></section>
    <section className="stack"><h2>{t('depositOnline')}</h2><p className="muted">{t('depositOnlineHint')}</p><div className="grid2">{num('depositAsk', 'depositAskLabel')}<Select label={t('depositWho')} value={String(f.depositMissed ?? 0)} onChange={v => setF({ ...f, depositMissed: Number(v) })} options={[...new Set([0, 1, 2, 3, f.depositMissed ?? 0])].map(n => ({ value: String(n), label: n ? t('depositAfter', { n }) : t('depositAll') }))} />{text('depositLink', 'depositLinkLabel')}</div>{!!f.depositMissed && <p className="muted">{t('depositWhoHint')}</p>}{in3('depositHow', 'depositHowLabel')}</section>
    <section className="stack"><div className="row between"><h2>{t('automatic')}</h2><Segments label={t('automatic')} value={lang} onChange={setLang} options={langs.map(l => ({ value: l.id, label: l.label }))} /></div><p className="muted">{t('fields')}</p>{kinds.map(k => <Area key={lang + k} label={t(`k_${k}`)} rows={2} auto value={f[box][k]} onChange={v => setF({ ...f, [box]: { ...f[box], [k]: v } })} />)}</section>
    <div className="row end sticky"><Button type="submit" busy={act.busy}>{t('save')}</Button></div></form><PinForm />{!__DEMO__ && <CopyData />}</>
}
function PinForm() {
  const { t } = useI18n(), run = useRun(), toast = useToast(), [current, setCurrent] = useState(''), [pin, setPin] = useState(''), clean = (v: string) => v.replace(/\D/g, '').slice(0, 12)
  return <form className="stack settings" onSubmit={e => { e.preventDefault(); void run(async () => { setToken((await api('PUT', 'owner/pin', { current, pin })).token); setCurrent(''); setPin(''); toast(t('pinChanged')) }) }}><h2>{t('ownerPin')}</h2><div className="grid2"><Field label={t('currentPin')} type="password" inputMode="numeric" autoComplete="current-password" dir="ltr" value={current} onChange={e => setCurrent(clean(e.target.value))} /><Field label={t('newPin')} type="password" inputMode="numeric" autoComplete="new-password" dir="ltr" value={pin} onChange={e => setPin(clean(e.target.value))} /></div><div><Button type="submit" kind="line" busy={run.busy} disabled={current.length < 6 || pin.length < 6}>{t('changePin')}</Button></div></form>
}

function Share() {
  const i = useI18n(), { t } = i, { s } = useStaff(), run = useRun(), toast = useToast(), url = bookingUrl(s.settings.bookingUrl)
  return <div className="share"><div className="mirror"><Mark size={84} /><Wordmark name={i.text(s.settings, 'shopName')} size={44} /><p>{t('heroTitle')}</p><Qr url={urlFrom(s.settings.bookingUrl, 'poster')} /><small dir="ltr">{url.replace(/^https?:\/\//, '')}</small></div>
    <div className="stack"><h2>{t('shareTitle')}</h2><p>{t('shareText')}</p><Field label={t('link')} value={url} readOnly dir="ltr" onFocus={e => e.target.select()} /><div className="row"><Button onClick={() => run(async () => { await navigator.clipboard.writeText(url); toast(t('copied')) })}><Copy size={18} />{t('copy')}</Button>{!__DEMO__ && <Button kind="line" onClick={() => window.print()}><Printer size={18} />{t('print')}</Button>}</div>
      <h2 className="later">{t('linksTitle')}</h2><Links /><Sources />
      <h2 className="later">{t('screen')}</h2><p>{t('screenHint')}</p><div><Button kind="line" onClick={() => go('staff-screen')}><Tv size={18} />{t('openScreen')}</Button></div></div></div>
}
