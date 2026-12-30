import { Copy, ExternalLink, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { api, setToken } from '../lib/api.ts'
import { useI18n } from '../lib/i18n.tsx'
import { href } from '../lib/router.ts'
import { Button, Confirm, Face, Field, Segments, Toggle, useRun, useToast } from '../ui.tsx'
import { In3, PhotoPick, readPhoto, textsOf } from './bits.tsx'
import { Hours } from './hours.tsx'
import { fullUrl } from '../lib/links.ts'
import { Qr } from './qr.tsx'
import { useStaff } from './state.tsx'

/** A barber's own corner: their days, the page their clients see, and their PIN. */
export function Me() {
  const { t } = useI18n(), [tab, setTab] = useState<'hours' | 'page' | 'link' | 'pin'>('hours')
  return <><header className="desk-head"><h1>{t('myDesk')}</h1></header><Segments label={t('myDesk')} value={tab} onChange={setTab} options={[{ value: 'hours', label: t('myHours') }, { value: 'page', label: t('myPage') }, { value: 'link', label: t('myLink') }, { value: 'pin', label: t('pin') }]} /><div className="tab" key={tab}>{tab === 'hours' ? <Hours /> : tab === 'page' ? <Page /> : tab === 'link' ? <MyLink /> : <Pin />}</div></>
}

function Page() {
  const i = useI18n(), { t } = i, { s, act } = useStaff(), b = s.barbers.find(x => x.id === s.session.barberId)!, run = useRun(), upload = useRun(), more = useRun(), [gone, setGone] = useState('')
  const [texts, setTexts] = useState(textsOf(b, 'specialty', 'bio')), [photo, setPhoto] = useState(b.photo), [ids, setIds] = useState(b.serviceIds), [weddings, setWeddings] = useState(b.weddings), mine = s.photos.filter(p => p.barberId === b.id)
  return <><form className="stack" onSubmit={e => { e.preventDefault(); void run(() => act('PUT', 'staff/me', { ...texts, photo, serviceIds: ids, weddings }, t('saved'))) }}>
    <div className="row"><Face name={i.of(b)} photo={photo} size={88} /><PhotoPick label={t('uploadPhoto')} busy={upload.busy} onFile={f => void upload(async () => setPhoto(await readPhoto(f, 600)))} />{photo && <Button kind="quiet" onClick={() => setPhoto('')}>{t('remove')}</Button>}</div>
    <In3 label={t('specialty')} k="specialty" value={texts} onChange={setTexts} max={60} /><In3 label={t('bio')} k="bio" value={texts} onChange={setTexts} max={400} long /><p className="muted">{t('emptyShowsEnglish')}</p>
    <Toggle label={t('doesAll')} on={!ids} onChange={v => setIds(v ? null : s.services.map(x => x.id))} />{ids && <div className="row chips">{s.services.map(x => <button key={x.id} type="button" className="chip" aria-pressed={ids.includes(x.id)} onClick={() => setIds(ids.includes(x.id) ? ids.filter(y => y !== x.id) : [...ids, x.id])}>{i.of(x)}</button>)}</div>}
    <Toggle label={t('iDoWeddings')} on={weddings} onChange={setWeddings} />
    <div className="row"><Button type="submit" busy={run.busy || upload.busy}>{t('save')}</Button></div></form>
    <section className="stack my-work"><h2>{t('myWork')}</h2>{mine.length > 0 ? <ul className="photos edit">{mine.map(p => <li key={p.id}><img src={p.image} alt={t('photo')} loading="lazy" /><button type="button" className="icon-btn" aria-label={t('remove')} onClick={() => setGone(p.id)}><Trash2 size={18} /></button></li>)}</ul> : <p className="empty">{t('noMyWork')}</p>}<div><PhotoPick label={t('uploadPhoto')} busy={more.busy} onFile={f => void more(async () => act('POST', 'staff/photos', { image: await readPhoto(f, 1200) }))} /></div></section>
    {gone && <Confirm title={t('photo')} text={t('removeSure')} yes={t('remove')} no={t('keep')} onClose={() => setGone('')} onYes={() => act('DELETE', 'staff/photos/' + gone)} />}</>
}

function MyLink() {
  const i = useI18n(), { t } = i, { s } = useStaff(), run = useRun(), toast = useToast(), b = s.barbers.find(x => x.id === s.session.barberId)!, url = fullUrl('with', { id: b.id })
  return <div className="share"><div className="mirror"><Face name={i.of(b)} photo={b.photo} size={96} /><h2>{i.of(b)}</h2><Qr url={url} /><small dir="ltr">{url.replace(/^https?:\/\//, '')}</small></div>
    <div className="stack"><h2>{t('myLinkTitle')}</h2><p>{t('myLinkText')}</p><Field label={t('link')} value={url} readOnly dir="ltr" onFocus={e => e.target.select()} /><div className="row"><Button onClick={() => run(async () => { await navigator.clipboard.writeText(url); toast(t('copied')) })}><Copy size={18} />{t('copy')}</Button><a className="btn btn-line" href={href('with', { id: b.id })}><ExternalLink size={18} />{t('seePage')}</a></div></div></div>
}

function Pin() {
  const { t } = useI18n(), run = useRun(), toast = useToast(), [current, setCurrent] = useState(''), [pin, setPin] = useState(''), clean = (v: string) => v.replace(/\D/g, '').slice(0, 12)
  return <form className="stack pin-form" onSubmit={e => { e.preventDefault(); void run(async () => { setToken((await api('PUT', 'staff/pin', { current, pin })).token); setCurrent(''); setPin(''); toast(t('pinChanged')) }) }}><Field label={t('currentPin')} type="password" inputMode="numeric" autoComplete="current-password" dir="ltr" value={current} onChange={e => setCurrent(clean(e.target.value))} /><Field label={t('newPin')} type="password" inputMode="numeric" autoComplete="new-password" dir="ltr" value={pin} onChange={e => setPin(clean(e.target.value))} /><div><Button type="submit" busy={run.busy} disabled={current.length < 6 || pin.length < 6}>{t('changePin')}</Button></div></form>
}
