import qrcode from 'qrcode-generator'
import { Copy, ImagePlus, Pencil, Plus, Printer, Trash2 } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import type { DayHours, Service, Settings, StaffBarber, TemplateKey } from '../../shared/types.ts'
import { hhmm, minutes } from '../../shared/time.ts'
import { api, setToken } from '../lib/api.ts'
import { useI18n, type Word } from '../lib/i18n.tsx'
import { Area, Button, Confirm, Face, Field, Mark, Segments, Sheet, Toggle, useRun, useToast } from '../ui.tsx'
import { Stars } from '../customer/home.tsx'
import { AddSheet } from './add-sheet.tsx'
import { useAct, useStaff } from './state.tsx'

const tabs = ['tabServices', 'tabTeam', 'tabHours', 'tabReviews', 'tabPhotos', 'tabSettings', 'tabShare'] as const
export function Shop() {
  const { t } = useI18n(), [tab, setTab] = useState<typeof tabs[number]>('tabServices')
  const Tab = { tabServices: Services, tabTeam: Team, tabHours: Hours, tabReviews: Reviews, tabPhotos: Photos, tabSettings: SettingsForm, tabShare: Share }[tab]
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

function Services() {
  const i = useI18n(), { t } = i, { s } = useStaff(), [edit, setEdit] = useState<Service | 'new' | null>(null)
  return <><ul className="rows">{s.services.map(x => <li key={x.id}><button type="button" className="line" onClick={() => setEdit(x)}><span className="grow"><b>{i.of(x)}</b><small className="num">{t('min', { n: x.duration })}</small></span>{!x.active && <span className="status status-cancelled">{t('hidden')}</span>}<span className="num">{i.money(x.price, s.settings.currency)}</span><Pencil size={16} className="soft-icon" /></button></li>)}</ul><Button kind="line" onClick={() => setEdit('new')}><Plus size={18} />{t('addService')}</Button>{edit && <ServiceSheet x={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}</>
}
function ServiceSheet({ x, onClose }: { x: Service | null; onClose: () => void }) {
  const { t } = useI18n(), { act } = useStaff(), run = useRun(), [sure, setSure] = useState(false), [f, setF] = useState({ name: x?.name ?? '', nameAr: x?.nameAr ?? '', duration: String(x?.duration ?? 30), price: String(x?.price ?? ''), active: x?.active ?? true })
  const set = (k: 'name' | 'nameAr' | 'duration' | 'price') => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  return <Sheet title={x ? x.name : t('addService')} onClose={onClose}><form className="stack" onSubmit={e => { e.preventDefault(); void run(async () => { await act('PUT', 'owner/services/' + (x?.id ?? 'new'), { ...f, duration: Number(f.duration), price: Number(f.price) }, t('saved')); onClose() }) }}>
    <div className="grid2"><Field label={t('nameEn')} value={f.name} onChange={set('name')} dir="ltr" required /><Field label={t('nameAr')} value={f.nameAr} onChange={set('nameAr')} dir="rtl" /><Field label={t('minutesLabel')} type="number" min={5} max={480} step={5} value={f.duration} onChange={set('duration')} required dir="ltr" /><Field label={t('price')} type="number" min={0} value={f.price} onChange={set('price')} required dir="ltr" /></div>
    <Toggle label={t('active')} on={f.active} onChange={active => setF({ ...f, active })} /><div className="row between">{x ? <Button kind="quiet" className="bad" onClick={() => setSure(true)}><Trash2 size={16} />{t('remove')}</Button> : <span />}<Button type="submit" busy={run.busy}>{t('save')}</Button></div></form>
    {sure && x && <Confirm title={x.name} text={t('removeSure')} yes={t('remove')} no={t('keep')} onClose={() => setSure(false)} onYes={async () => { await act('DELETE', 'owner/services/' + x.id); onClose() }} />}</Sheet>
}

function Team() {
  const i = useI18n(), { t } = i, { s } = useStaff(), [edit, setEdit] = useState<StaffBarber | 'new' | null>(null)
  return <><ul className="rows">{s.barbers.map(b => <li key={b.id}><button type="button" className="line" onClick={() => setEdit(b)}><Face name={i.of(b)} photo={b.photo} size={48} /><span className="grow"><b>{i.of(b)}</b><small>{i.pick(b.specialty, b.specialtyAr)}</small></span>{!b.active ? <span className="status status-cancelled">{t('hidden')}</span> : <span className={b.hasPin ? 'status' : 'status status-noshow'}>{t(b.hasPin ? 'hasPin' : 'noPin')}</span>}<Pencil size={16} className="soft-icon" /></button></li>)}</ul><Button kind="line" onClick={() => setEdit('new')}><Plus size={18} />{t('addBarber')}</Button>{edit && <BarberSheet b={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}</>
}
function BarberSheet({ b, onClose }: { b: StaffBarber | null; onClose: () => void }) {
  const i = useI18n(), { t } = i, { s, act } = useStaff(), run = useRun(), upload = useRun()
  const [f, setF] = useState({ name: b?.name ?? '', nameAr: b?.nameAr ?? '', specialty: b?.specialty ?? '', specialtyAr: b?.specialtyAr ?? '', commission: String(b?.commission ?? 50), pin: '' }), [photo, setPhoto] = useState(b?.photo ?? ''), [active, setActive] = useState(b?.active ?? true), [hours, setHours] = useState<DayHours[] | null>(b?.hours ?? null), [ids, setIds] = useState<string[] | null>(b?.serviceIds ?? null)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  return <Sheet wide title={b ? i.of(b) : t('addBarber')} onClose={onClose}><form className="stack" onSubmit={e => { e.preventDefault(); void run(async () => { await act('PUT', 'owner/barbers/' + (b?.id ?? 'new'), { ...f, commission: Number(f.commission), photo, active, hours, serviceIds: ids }, t('saved')); onClose() }) }}>
    <div className="row"><Face name={f.name || '?'} photo={photo} size={72} /><PhotoPick label={t('uploadPhoto')} busy={upload.busy} onFile={file => void upload(async () => setPhoto(await readPhoto(file, 600)))} />{photo && <Button kind="quiet" onClick={() => setPhoto('')}>{t('remove')}</Button>}</div>
    <div className="grid2"><Field label={t('nameEn')} value={f.name} onChange={set('name')} dir="ltr" required /><Field label={t('nameAr')} value={f.nameAr} onChange={set('nameAr')} dir="rtl" /><Field label={t('specialtyEn')} value={f.specialty} onChange={set('specialty')} dir="ltr" /><Field label={t('specialtyAr')} value={f.specialtyAr} onChange={set('specialtyAr')} dir="rtl" /><Field label={t('commission')} type="number" min={0} max={100} value={f.commission} onChange={set('commission')} dir="ltr" /><Field label={t('newPin')} type="password" inputMode="numeric" autoComplete="new-password" value={f.pin} onChange={e => setF({ ...f, pin: e.target.value.replace(/\D/g, '').slice(0, 12) })} dir="ltr" hint={b?.hasPin ? t('hasPin') : t('noPin')} /></div>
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
  const i = useI18n(), { t } = i, { s } = useStaff(), act = useAct(), [hours, setHours] = useState(s.settings.hours), [add, setAdd] = useState(false), ahead = s.blocks.filter(b => b.date >= s.today).sort((a, b) => (a.date + hhmm(a.start)).localeCompare(b.date + hhmm(b.start)))
  return <div className="today-cols"><section className="stack"><h2>{t('weekHours')}</h2><Week value={hours} onChange={setHours} /><Button busy={act.busy} disabled={JSON.stringify(hours) === JSON.stringify(s.settings.hours)} onClick={() => act('PUT', 'owner/settings', { hours }, t('saved'))}>{t('save')}</Button></section>
    <section className="stack"><h2>{t('closures')}</h2>{ahead.length ? <ul className="rows">{ahead.map(b => <li key={b.id} className="line still"><span className="grow"><b>{i.date(b.date, { weekday: 'short', day: 'numeric', month: 'short' })}</b><small className="num">{b.end - b.start >= 1439 ? t('wholeDay') : <bdi dir="ltr">{hhmm(b.start)}–{hhmm(b.end)}</bdi>}{t('comma')}{b.barberId ? i.of(s.barbers.find(x => x.id === b.barberId)) : t('everyone')}{b.reason && <>{t('comma')}<bdi>{b.reason}</bdi></>}</small></span><button type="button" className="icon-btn" aria-label={t('remove')} onClick={() => act('DELETE', 'staff/blocks/' + b.id)}><Trash2 size={18} /></button></li>)}</ul> : <p className="empty">{t('noClosures')}</p>}<Button kind="line" onClick={() => setAdd(true)}><Plus size={18} />{t('blockTime')}</Button></section>{add && <AddSheet kind="block" onClose={() => setAdd(false)} />}</div>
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

type TextKey = 'shopName' | 'shopNameAr' | 'about' | 'aboutAr' | 'phone' | 'whatsapp' | 'instagram' | 'address' | 'addressAr' | 'mapsUrl' | 'currency' | 'timezone' | 'countryCode' | 'bookingUrl'
type NumKey = 'slotMinutes' | 'leadMinutes' | 'daysAhead' | 'cancelHours' | 'maxActivePerPhone' | 'loyaltyEvery' | 'remindHours'
const kinds: TemplateKey[] = ['confirm', 'reminder', 'moved', 'cancelled', 'waitlist', 'queue', 'broadcast']
function SettingsForm() {
  const { t } = useI18n(), { s } = useStaff(), act = useAct(), [f, setF] = useState<Settings>(s.settings), [lang, setLang] = useState<'en' | 'ar'>('en'), { hours: _, ...body } = f
  const text = (k: TextKey, label: Word, dir: 'ltr' | 'rtl' = 'ltr') => <Field key={k} label={t(label)} value={f[k]} dir={dir} onChange={e => setF({ ...f, [k]: e.target.value })} />
  const num = (k: NumKey, label: Word) => <Field key={k} label={t(label)} type="number" min={0} dir="ltr" value={String(f[k])} onChange={e => setF({ ...f, [k]: Number(e.target.value) })} />
  const box = lang === 'en' ? 'templates' : 'templatesAr'
  return <><form className="stack settings" onSubmit={e => { e.preventDefault(); void act('PUT', 'owner/settings', body, t('saved')) }}>
    <section className="stack"><h2>{t('shopDetails')}</h2><div className="grid2">{text('shopName', 'shopNameEn')}{text('shopNameAr', 'shopNameAr', 'rtl')}{text('phone', 'phone')}{text('whatsapp', 'whatsappNo')}{text('address', 'address')}{text('addressAr', 'addressAr', 'rtl')}{text('about', 'aboutEn')}{text('aboutAr', 'aboutAr', 'rtl')}{text('mapsUrl', 'mapsUrl')}{text('instagram', 'instagram')}{text('bookingUrl', 'link')}{text('currency', 'currency')}{text('countryCode', 'countryCode')}{text('timezone', 'timezone')}</div></section>
    <section className="stack"><h2>{t('rules')}</h2><div className="grid2">{num('slotMinutes', 'slotMinutes')}{num('leadMinutes', 'leadMinutes')}{num('daysAhead', 'daysAhead')}{num('cancelHours', 'cancelHours')}{num('maxActivePerPhone', 'maxActive')}{num('loyaltyEvery', 'loyaltyEvery')}{num('remindHours', 'remindHours')}</div><Toggle label={t('queueOnLabel')} on={f.queueOn} onChange={queueOn => setF({ ...f, queueOn })} /><Toggle label={t('autoConfirm')} on={f.autoConfirm} onChange={autoConfirm => setF({ ...f, autoConfirm })} /></section>
    <section className="stack"><div className="row between"><h2>{t('automatic')}</h2><Segments label={t('automatic')} value={lang} onChange={setLang} options={[{ value: 'en', label: t('english') }, { value: 'ar', label: t('arabic') }]} /></div><p className="muted">{t('fields')}</p>{kinds.map(k => <Area key={lang + k} label={t(`k_${k}`)} rows={2} auto value={f[box][k]} onChange={v => setF({ ...f, [box]: { ...f[box], [k]: v } })} />)}</section>
    <div className="row end sticky"><Button type="submit" busy={act.busy}>{t('save')}</Button></div></form><PinForm /></>
}
function PinForm() {
  const { t } = useI18n(), run = useRun(), toast = useToast(), [current, setCurrent] = useState(''), [pin, setPin] = useState(''), clean = (v: string) => v.replace(/\D/g, '').slice(0, 12)
  return <form className="stack settings" onSubmit={e => { e.preventDefault(); void run(async () => { setToken((await api('PUT', 'owner/pin', { current, pin })).token); setCurrent(''); setPin(''); toast(t('pinChanged')) }) }}><h2>{t('ownerPin')}</h2><div className="grid2"><Field label={t('currentPin')} type="password" inputMode="numeric" autoComplete="current-password" dir="ltr" value={current} onChange={e => setCurrent(clean(e.target.value))} /><Field label={t('newPin')} type="password" inputMode="numeric" autoComplete="new-password" dir="ltr" value={pin} onChange={e => setPin(clean(e.target.value))} /></div><div><Button type="submit" kind="line" busy={run.busy} disabled={current.length < 6 || pin.length < 6}>{t('changePin')}</Button></div></form>
}

function Share() {
  const i = useI18n(), { t } = i, { s } = useStaff(), run = useRun(), toast = useToast(), url = s.settings.bookingUrl || (__DEMO__ ? 'https://your-shop.example' : location.origin)
  const path = useMemo(() => { const q = qrcode(0, 'M'); q.addData(url); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; return { d, n } }, [url])
  const wrap: ReactNode = <div className="poster"><Mark size={56} /><h2>{i.pick(s.settings.shopName, s.settings.shopNameAr)}</h2><svg viewBox={`-3 -3 ${path.n + 6} ${path.n + 6}`} role="img" aria-label={url} shapeRendering="crispEdges"><rect x="-3" y="-3" width="100%" height="100%" fill="#fff" /><path d={path.d} fill="#12211b" /></svg><p dir="ltr">{url.replace(/^https?:\/\//, '')}</p></div>
  return <div className="share">{wrap}<div className="stack"><h2>{t('shareTitle')}</h2><p>{t('shareText')}</p><Field label={t('link')} value={url} readOnly dir="ltr" onFocus={e => e.target.select()} /><div className="row"><Button onClick={() => run(async () => { await navigator.clipboard.writeText(url); toast(t('copied')) })}><Copy size={18} />{t('copy')}</Button>{!__DEMO__ && <Button kind="line" onClick={() => window.print()}><Printer size={18} />{t('print')}</Button>}</div></div></div>
}
