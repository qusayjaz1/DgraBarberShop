import { ArrowLeft, ArrowRight, Copy, ImagePlus, Pencil, Plus, Printer, Trash2, Tv } from 'lucide-react'
import { useState } from 'react'
import { arts, onWall } from '../../shared/cuts.ts'
import { langs } from '../../shared/lang.ts'
import type { DayHours, Lang, Product, Service, Settings, StaffBarber, Style, TemplateKey } from '../../shared/types.ts'
import { hhmm, minutes } from '../../shared/time.ts'
import { api, setToken } from '../lib/api.ts'
import { useI18n, type Word } from '../lib/i18n.tsx'
import { Area, Button, Confirm, CutPic, Face, Field, ProductPic, Segments, Select, Sheet, Toggle, useRun, useToast } from '../ui.tsx'
import { tileOf } from '../heads.ts'
import { Mark, Wordmark } from '../logo.tsx'
import { go } from '../lib/router.ts'
import { Stars } from '../customer/home.tsx'
import { AddSheet } from './add-sheet.tsx'
import { bookingUrl, Qr } from './qr.tsx'
import { useAct, useStaff } from './state.tsx'

const tabs = ['tabCuts', 'tabServices', 'tabProducts', 'tabTeam', 'tabHours', 'tabReviews', 'tabPhotos', 'tabSettings', 'tabShare'] as const
export function Shop() {
  const { t } = useI18n(), [tab, setTab] = useState<typeof tabs[number]>('tabCuts')
  const Tab = { tabCuts: Cuts, tabServices: Services, tabProducts: Products, tabTeam: Team, tabHours: Hours, tabReviews: Reviews, tabPhotos: Photos, tabSettings: SettingsForm, tabShare: Share }[tab]
  return <><header className="desk-head"><h1>{t('shop')}</h1></header><Segments label={t('shop')} value={tab} onChange={setTab} options={tabs.map(value => ({ value, label: t(value) }))} /><div className="tab" key={tab}><Tab /></div></>
}

/** Shrinks a phone photo in the browser before it is sent. */
async function readPhoto(file: File, max: number): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('image') }), k = Math.min(1, max / Math.max(bitmap.width, bitmap.height)), c = document.createElement('canvas')
  c.width = Math.round(bitmap.width * k); c.height = Math.round(bitmap.height * k)
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bitmap, 0, 0, c.width, c.height)
  return (await api<{ url: string }>('POST', 'owner/images', { data: c.toDataURL('image/jpeg', .82) })).url
}
const PhotoPick = ({ label, onFile, busy }: { label: string; onFile: (f: File) => void; busy?: boolean }) => <label className={`btn btn-line filepick ${busy ? 'busy' : ''}`}>{busy ? <span className="spin" /> : <ImagePlus size={18} />}{label}<input type="file" accept="image/*" disabled={busy} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f) }} /></label>

type Texts = Record<string, string>
const suffixes: { suffix: string; word: Word; dir: 'ltr' | 'rtl' }[] = [{ suffix: '', word: 'english', dir: 'ltr' }, { suffix: 'Ar', word: 'arabic', dir: 'rtl' }, { suffix: 'He', word: 'hebrew', dir: 'rtl' }]
const textsOf = (x: object | null, ...keys: string[]): Texts => Object.fromEntries(keys.flatMap(k => suffixes.map(l => [k + l.suffix, String((x as Record<string, unknown> | null)?.[k + l.suffix] ?? '')])))
/** One text the customers read, in all three languages. Only the English is needed. */
function In3({ label, k, value, onChange, required, max }: { label: string; k: string; value: Texts; onChange: (v: Texts) => void; required?: boolean; max?: number }) {
  const { t } = useI18n()
  return <div className="in3">{suffixes.map(l => <Field key={l.suffix} label={`${label} (${t(l.word)})`} dir={l.dir} maxLength={max} required={required && !l.suffix} value={value[k + l.suffix] ?? ''} onChange={e => onChange({ ...value, [k + l.suffix]: e.target.value })} />)}</div>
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

function Services() {
  const i = useI18n(), { t } = i, { s } = useStaff(), [edit, setEdit] = useState<Service | 'new' | null>(null)
  return <><ul className="rows">{s.services.map(x => <li key={x.id}><button type="button" className="line" onClick={() => setEdit(x)}><span className="grow"><b>{i.of(x)}</b><small className="num">{t('min', { n: x.duration })}</small></span>{!x.active && <span className="status status-cancelled">{t('hidden')}</span>}<span className="num">{i.money(x.price, s.settings.currency)}</span><Pencil size={16} className="soft-icon" /></button></li>)}</ul><Button kind="line" onClick={() => setEdit('new')}><Plus size={18} />{t('addService')}</Button>{edit && <ServiceSheet x={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}</>
}
function ServiceSheet({ x, onClose }: { x: Service | null; onClose: () => void }) {
  const { t } = useI18n(), { act } = useStaff(), run = useRun(), [sure, setSure] = useState(false), [names, setNames] = useState(textsOf(x, 'name')), [f, setF] = useState({ duration: String(x?.duration ?? 30), price: String(x?.price ?? ''), active: x?.active ?? true })
  const set = (k: 'duration' | 'price') => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  return <Sheet title={x ? x.name : t('addService')} onClose={onClose}><form className="stack" onSubmit={e => { e.preventDefault(); void run(async () => { await act('PUT', 'owner/services/' + (x?.id ?? 'new'), { ...f, ...names, duration: Number(f.duration), price: Number(f.price) }, t('saved')); onClose() }) }}>
    <In3 label={t('name')} k="name" value={names} onChange={setNames} required max={60} /><div className="grid2"><Field label={t('minutesLabel')} type="number" min={5} max={480} step={5} value={f.duration} onChange={set('duration')} required dir="ltr" /><Field label={t('price')} type="number" min={0} value={f.price} onChange={set('price')} required dir="ltr" /></div>
    <Toggle label={t('active')} on={f.active} onChange={active => setF({ ...f, active })} /><div className="row between">{x ? <Button kind="quiet" className="bad" onClick={() => setSure(true)}><Trash2 size={16} />{t('remove')}</Button> : <span />}<Button type="submit" busy={run.busy}>{t('save')}</Button></div></form>
    {sure && x && <Confirm title={x.name} text={t('removeSure')} yes={t('remove')} no={t('keep')} onClose={() => setSure(false)} onYes={async () => { await act('DELETE', 'owner/services/' + x.id); onClose() }} />}</Sheet>
}

function Team() {
  const i = useI18n(), { t } = i, { s } = useStaff(), [edit, setEdit] = useState<StaffBarber | 'new' | null>(null)
  return <><ul className="rows">{s.barbers.map(b => <li key={b.id}><button type="button" className="line" onClick={() => setEdit(b)}><Face name={i.of(b)} photo={b.photo} size={48} /><span className="grow"><b>{i.of(b)}</b><small>{i.text(b, 'specialty')}</small></span>{!b.active ? <span className="status status-cancelled">{t('hidden')}</span> : <span className={b.hasPin ? 'status' : 'status status-noshow'}>{t(b.hasPin ? 'hasPin' : 'noPin')}</span>}<Pencil size={16} className="soft-icon" /></button></li>)}</ul><Button kind="line" onClick={() => setEdit('new')}><Plus size={18} />{t('addBarber')}</Button>{edit && <BarberSheet b={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}</>
}
function BarberSheet({ b, onClose }: { b: StaffBarber | null; onClose: () => void }) {
  const i = useI18n(), { t } = i, { s, act } = useStaff(), run = useRun(), upload = useRun()
  const [names, setNames] = useState(textsOf(b, 'name', 'specialty')), [f, setF] = useState({ commission: String(b?.commission ?? 50), pin: '' }), [photo, setPhoto] = useState(b?.photo ?? ''), [active, setActive] = useState(b?.active ?? true), [hours, setHours] = useState<DayHours[] | null>(b?.hours ?? null), [ids, setIds] = useState<string[] | null>(b?.serviceIds ?? null)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  return <Sheet wide title={b ? i.of(b) : t('addBarber')} onClose={onClose}><form className="stack" onSubmit={e => { e.preventDefault(); void run(async () => { await act('PUT', 'owner/barbers/' + (b?.id ?? 'new'), { ...f, ...names, commission: Number(f.commission), photo, active, hours, serviceIds: ids }, t('saved')); onClose() }) }}>
    <div className="row"><Face name={names.name || '?'} photo={photo} size={72} /><PhotoPick label={t('uploadPhoto')} busy={upload.busy} onFile={file => void upload(async () => setPhoto(await readPhoto(file, 600)))} />{photo && <Button kind="quiet" onClick={() => setPhoto('')}>{t('remove')}</Button>}</div>
    <In3 label={t('name')} k="name" value={names} onChange={setNames} required max={40} /><In3 label={t('specialty')} k="specialty" value={names} onChange={setNames} max={60} />
    <div className="grid2"><Field label={t('commission')} type="number" min={0} max={100} value={f.commission} onChange={set('commission')} dir="ltr" /><Field label={t('newPin')} type="password" inputMode="numeric" autoComplete="new-password" value={f.pin} onChange={e => setF({ ...f, pin: e.target.value.replace(/\D/g, '').slice(0, 12) })} dir="ltr" hint={b?.hasPin ? t('hasPin') : t('noPin')} /></div>
    <Toggle label={t('working')} on={active} onChange={setActive} />
    <Toggle label={t('doesAll')} on={!ids} onChange={v => setIds(v ? null : s.services.map(x => x.id))} />{ids && <div className="row chips">{s.services.map(x => <button key={x.id} type="button" className="chip" aria-pressed={ids.includes(x.id)} onClick={() => setIds(ids.includes(x.id) ? ids.filter(y => y !== x.id) : [...ids, x.id])}>{i.of(x)}</button>)}</div>}
    <Toggle label={t('ownHours')} on={!!hours} onChange={v => setHours(v ? s.settings.hours : null)} />{hours && <Week value={hours} onChange={setHours} />}
    <div className="row end sticky"><Button type="submit" busy={run.busy || upload.busy}>{t('save')}</Button></div></form></Sheet>
}

function Week({ value, onChange }: { value: DayHours[]; onChange: (h: DayHours[]) => void }) {
  const i = useI18n(), { t } = i, set = (k: number, v: Partial<DayHours>) => onChange(value.map((h, n) => n === k ? { ...h, ...v } : h)), name = (k: number) => i.date(`2026-02-0${k + 1}`, { weekday: 'long' })
  return <div className="week-form">{value.map((h, k) => <div key={k}><Toggle label={name(k)} on={!h.closed} onChange={v => set(k, { closed: !v })} />{h.closed ? <span className="muted">{t('closed')}</span> : <span className="row nowrap"><input type="time" step={900} aria-label={`${name(k)} ${t('openFrom')}`} value={hhmm(h.open)} onChange={e => e.target.value && set(k, { open: minutes(e.target.value) })} /><input type="time" step={900} aria-label={`${name(k)} ${t('openTo')}`} value={hhmm(Math.min(1439, h.close))} onChange={e => e.target.value && set(k, { close: minutes(e.target.value) })} /></span>}</div>)}</div>
}
function Hours() {
  const i = useI18n(), { t } = i, { s } = useStaff(), act = useAct(), [hours, setHours] = useState(s.settings.hours), [add, setAdd] = useState(false), sorted = s.blocks.filter(b => b.date >= s.today).sort((a, b) => (a.date + hhmm(a.start)).localeCompare(b.date + hhmm(b.start)))
  const ahead = sorted.filter((b, k) => !b.range || sorted.findIndex(x => x.range === b.range) === k).map(b => ({ ...b, last: b.range ? sorted.filter(x => x.range === b.range).at(-1)!.date : b.date })), short = (d: string) => i.date(d, { weekday: 'short', day: 'numeric', month: 'short' })
  return <div className="today-cols"><section className="stack"><h2>{t('weekHours')}</h2><Week value={hours} onChange={setHours} /><Button busy={act.busy} disabled={JSON.stringify(hours) === JSON.stringify(s.settings.hours)} onClick={() => act('PUT', 'owner/settings', { hours }, t('saved'))}>{t('save')}</Button></section>
    <section className="stack"><h2>{t('closures')}</h2>{ahead.length ? <ul className="rows">{ahead.map(b => <li key={b.id} className="line still"><span className="grow"><b>{short(b.date)}{b.last !== b.date && ` – ${short(b.last)}`}</b><small className="num">{b.end - b.start >= 1439 ? t('wholeDay') : <bdi dir="ltr">{hhmm(b.start)}–{hhmm(b.end)}</bdi>}{t('comma')}{b.barberId ? i.of(s.barbers.find(x => x.id === b.barberId)) : t('everyone')}{b.reason && <>{t('comma')}<bdi>{b.reason}</bdi></>}</small></span><button type="button" className="icon-btn" aria-label={t('remove')} onClick={() => act('DELETE', 'staff/blocks/' + (b.range ?? b.id))}><Trash2 size={18} /></button></li>)}</ul> : <p className="empty">{t('noClosures')}</p>}<Button kind="line" onClick={() => setAdd(true)}><Plus size={18} />{t('blockTime')}</Button></section>{add && <AddSheet kind="block" onClose={() => setAdd(false)} />}</div>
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

type TextKey = 'phone' | 'whatsapp' | 'instagram' | 'mapsUrl' | 'currency' | 'timezone' | 'countryCode' | 'bookingUrl'
type NumKey = 'slotMinutes' | 'leadMinutes' | 'daysAhead' | 'cancelHours' | 'maxActivePerPhone' | 'loyaltyEvery' | 'remindHours'
const kinds: TemplateKey[] = ['confirm', 'reminder', 'moved', 'cancelled', 'waitlist', 'queue', 'broadcast']
function SettingsForm() {
  const { t } = useI18n(), { s } = useStaff(), act = useAct(), [f, setF] = useState<Settings>(s.settings), [lang, setLang] = useState<Lang>('en'), { hours: _, ...body } = f
  const text = (k: TextKey, label: Word) => <Field key={k} label={t(label)} value={f[k]} dir="ltr" onChange={e => setF({ ...f, [k]: e.target.value })} />
  const num = (k: NumKey, label: Word) => <Field key={k} label={t(label)} type="number" min={0} dir="ltr" value={String(f[k])} onChange={e => setF({ ...f, [k]: Number(e.target.value) })} />
  const box = ({ en: 'templates', ar: 'templatesAr', he: 'templatesHe' } as const)[lang], in3 = (k: 'shopName' | 'address' | 'about', label: Word) => <In3 label={t(label)} k={k} value={f as unknown as Texts} onChange={v => setF(v as unknown as Settings)} required={k === 'shopName'} />
  return <><form className="stack settings" onSubmit={e => { e.preventDefault(); void act('PUT', 'owner/settings', body, t('saved')) }}>
    <section className="stack"><h2>{t('shopDetails')}</h2>{in3('shopName', 'shopName')}{in3('address', 'address')}{in3('about', 'aboutLine')}<p className="muted">{t('emptyShowsEnglish')}</p><div className="grid2">{text('phone', 'phone')}{text('whatsapp', 'whatsappNo')}{text('mapsUrl', 'mapsUrl')}{text('instagram', 'instagram')}{text('bookingUrl', 'link')}{text('currency', 'currency')}{text('countryCode', 'countryCode')}{text('timezone', 'timezone')}</div></section>
    <section className="stack"><h2>{t('rules')}</h2><div className="grid2">{num('slotMinutes', 'slotMinutes')}{num('leadMinutes', 'leadMinutes')}{num('daysAhead', 'daysAhead')}{num('cancelHours', 'cancelHours')}{num('maxActivePerPhone', 'maxActive')}{num('loyaltyEvery', 'loyaltyEvery')}{num('remindHours', 'remindHours')}</div><Toggle label={t('queueOnLabel')} on={f.queueOn} onChange={queueOn => setF({ ...f, queueOn })} /><Toggle label={t('autoConfirm')} on={f.autoConfirm} onChange={autoConfirm => setF({ ...f, autoConfirm })} /></section>
    <section className="stack"><div className="row between"><h2>{t('automatic')}</h2><Segments label={t('automatic')} value={lang} onChange={setLang} options={langs.map(l => ({ value: l.id, label: l.label }))} /></div><p className="muted">{t('fields')}</p>{kinds.map(k => <Area key={lang + k} label={t(`k_${k}`)} rows={2} auto value={f[box][k]} onChange={v => setF({ ...f, [box]: { ...f[box], [k]: v } })} />)}</section>
    <div className="row end sticky"><Button type="submit" busy={act.busy}>{t('save')}</Button></div></form><PinForm /></>
}
function PinForm() {
  const { t } = useI18n(), run = useRun(), toast = useToast(), [current, setCurrent] = useState(''), [pin, setPin] = useState(''), clean = (v: string) => v.replace(/\D/g, '').slice(0, 12)
  return <form className="stack settings" onSubmit={e => { e.preventDefault(); void run(async () => { setToken((await api('PUT', 'owner/pin', { current, pin })).token); setCurrent(''); setPin(''); toast(t('pinChanged')) }) }}><h2>{t('ownerPin')}</h2><div className="grid2"><Field label={t('currentPin')} type="password" inputMode="numeric" autoComplete="current-password" dir="ltr" value={current} onChange={e => setCurrent(clean(e.target.value))} /><Field label={t('newPin')} type="password" inputMode="numeric" autoComplete="new-password" dir="ltr" value={pin} onChange={e => setPin(clean(e.target.value))} /></div><div><Button type="submit" kind="line" busy={run.busy} disabled={current.length < 6 || pin.length < 6}>{t('changePin')}</Button></div></form>
}

function Share() {
  const i = useI18n(), { t } = i, { s } = useStaff(), run = useRun(), toast = useToast(), url = bookingUrl(s.settings.bookingUrl)
  return <div className="share"><div className="mirror"><Mark size={84} /><Wordmark name={i.text(s.settings, 'shopName')} size={44} /><p>{t('heroTitle')}</p><Qr url={url} /><small dir="ltr">{url.replace(/^https?:\/\//, '')}</small></div>
    <div className="stack"><h2>{t('shareTitle')}</h2><p>{t('shareText')}</p><Field label={t('link')} value={url} readOnly dir="ltr" onFocus={e => e.target.select()} /><div className="row"><Button onClick={() => run(async () => { await navigator.clipboard.writeText(url); toast(t('copied')) })}><Copy size={18} />{t('copy')}</Button>{!__DEMO__ && <Button kind="line" onClick={() => window.print()}><Printer size={18} />{t('print')}</Button>}</div>
      <h2 className="later">{t('screen')}</h2><p>{t('screenHint')}</p><div><Button kind="line" onClick={() => go('staff-screen')}><Tv size={18} />{t('openScreen')}</Button></div></div></div>
}
