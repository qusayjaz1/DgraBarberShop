import { Check, Copy, Pencil, Plus, Printer } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { GuideStep, StaffBarber } from '../../shared/types.ts'
import { guideSteps, inOwn } from '../../shared/guide.ts'
import { say } from '../../shared/lang.ts'
import { api } from '../lib/api.ts'
import { useI18n, type Word } from '../lib/i18n.tsx'
import { go } from '../lib/router.ts'
import { Button, Confirm, Face, Field, Link, Sheet, Toggle, useRun, useToast } from '../ui.tsx'
import { useAsk, Week } from './hours.tsx'
import { Links } from './links.tsx'
import { bookingUrl, urlFrom } from '../lib/links.ts'
import { Qr } from './qr.tsx'
import { BarberSheet, ServiceSheet } from './shop.tsx'
import { useStaff } from './state.tsx'

const names: Record<GuideStep, Word> = { contact: 'guideContact', hours: 'guideHours', services: 'guideServices', team: 'guideTeam', share: 'guideShare' }

/** On Today until a new shop is filled in. What counts as done is read from the shop's own data, so filling it in elsewhere counts too. */
export function GuideCard() {
  const { t } = useI18n(), { s } = useStaff(), toast = useToast(), g = s.guide, had = useRef(!!g), [at, setAt] = useState<number | null>(null)
  useEffect(() => { if (had.current && !g) { setAt(null); toast(t('guideReady')) } had.current = !!g }, [g])
  if (!g) return null
  const left = guideSteps.filter(x => !g.done.includes(x))
  return (
    <section className="panel stack guide-card"><div className="row between"><h2>{t('guideTitle')}</h2><span className="muted num">{t('guideDone', { n: g.done.length, m: guideSteps.length })}</span></div>
      <div className="steps five" aria-hidden="true">{guideSteps.map(x => <i key={x} className={g.done.includes(x) ? 'on' : ''} />)}</div>
      <ul className="guide-list">{guideSteps.map((x, k) => <li key={x}><button type="button" className="chip" onClick={() => setAt(k)}>{g.done.includes(x) && <Check size={16} aria-hidden="true" />}{t(names[x])}{g.done.includes(x) && <span className="sr">{t('comma')}{t('guideOk')}</span>}</button></li>)}</ul>
      <div><Button onClick={() => setAt(guideSteps.indexOf(left[0]))}>{t(g.done.length ? 'guideGoOn' : 'guideStart')}</Button></div>
      {at !== null && <GuideSheet at={at} onAt={setAt} onClose={() => setAt(null)} />}
    </section>
  )
}

// The next step is the sign that it was saved. A toast would sit on the buttons.
interface StepProps { /** Saved: on to the next one. */ next: () => void; later: React.ReactNode }
function GuideSheet({ at, onAt, onClose }: { at: number; onAt: (n: number) => void; onClose: () => void }) {
  const { t } = useI18n(), step = guideSteps[at], last = at === guideSteps.length - 1, next = () => last ? onClose() : onAt(at + 1), top = useRef<HTMLParagraphElement>(null), moved = useRef(false)
  useEffect(() => { if (moved.current) { top.current?.focus(); top.current?.closest('dialog')?.scrollTo(0, 0) } moved.current = true }, [at])
  const Step = { contact: Contact, hours: HoursStep, services: ServicesStep, team: TeamStep, share: ShareStep }[step]
  const later = <>{at > 0 && <Button kind="quiet" onClick={() => onAt(at - 1)}>{t('back')}</Button>}<span className="grow" /><Button kind="line" onClick={next}>{t('guideLater')}</Button></>
  return <Sheet wide title={t(names[step])} onClose={onClose}><div className="stack guide" key={step}>
    <div><p ref={top} tabIndex={-1} className="muted num guide-at">{t('guideStep', { n: at + 1, m: guideSteps.length })}</p><div className="steps five" aria-hidden="true">{guideSteps.map((x, k) => <i key={x} className={k <= at ? 'on' : ''} />)}</div></div>
    <Step next={next} later={later} /></div></Sheet>
}

function Contact({ next, later }: StepProps) {
  const { t, lang } = useI18n(), { s, act } = useStaff(), run = useRun(), [start] = useState(s.settings), [f, setF] = useState<Record<string, string>>({}), now = { ...start, ...f }
  // One field each, in the language the owner reads. The other two are under Settings for who wants them.
  const own = (k: 'shopName' | 'area' | 'address', label: Word, max: number, stock = '') => <Field label={t(label)} dir="auto" required={k !== 'area'} maxLength={max} value={f[k + ({ en: '', ar: 'Ar', he: 'He' })[lang]] ?? say(start, k, lang)} onChange={e => setF({ ...f, ...inOwn(start as unknown as Record<string, string>, k, lang, e.target.value, stock) })} />
  const plain = (k: 'phone' | 'whatsapp' | 'instagram', label: Word) => <Field label={t(label)} dir="ltr" type={k === 'instagram' ? 'text' : 'tel'} required={k === 'phone'} value={now[k]} onChange={e => setF({ ...f, [k]: e.target.value })} />
  return <form className="stack" onSubmit={e => { e.preventDefault(); void run(async () => { await act('PUT', 'owner/settings', f); next() }) }}>
    <p>{t('guideContactText')}</p>
    {own('shopName', 'shopName', 40, 'Fadeline')}
    <div className="grid2">{plain('phone', 'phone')}{plain('whatsapp', 'whatsappNo')}{own('address', 'address', 160)}{own('area', 'areaLabel', 40)}{plain('instagram', 'instagram')}</div>
    <p className="muted">{t('guideOtherLangs')}</p>
    <div className="row sticky">{later}<Button type="submit" busy={run.busy}>{t('guideSave')}</Button></div></form>
}

function HoursStep({ next, later }: StepProps) {
  const { t } = useI18n(), { s, act } = useStaff(), run = useRun(), ask = useAsk(), [h, setH] = useState(s.settings.hours), same = JSON.stringify(h) === JSON.stringify(s.settings.hours)
  const done = async () => { await act('PUT', 'owner/guide', { step: 'hours' }); next() }
  return <><p>{t('guideHoursText')}</p><Week shop value={h} onChange={setH} />
    <div className="row sticky">{later}<Button busy={run.busy} onClick={() => run(async () => same ? done() : ask.send('PUT', 'staff/schedule', { shop: true, hours: h }, '', () => void run(done)))}>{t(same ? 'guideRight' : 'guideSave')}</Button></div>{ask.sheet}</>
}

function ServicesStep({ next, later }: StepProps) {
  const i = useI18n(), { t } = i, { s, act } = useStaff(), run = useRun(), [f, setF] = useState<Record<string, { price?: string; duration?: string; active?: boolean }>>({}), [more, setMore] = useState(false)
  const set = (id: string, v: typeof f[string]) => setF({ ...f, [id]: { ...f[id], ...v } }), changed = Object.keys(f).length > 0, some = s.services.some(x => f[x.id]?.active ?? x.active)
  return <form className="stack" onSubmit={e => { e.preventDefault(); void run(async () => {
    for (const [id, v] of Object.entries(f)) await api('PUT', 'owner/services/' + id, { ...v, ...(v.price !== undefined && { price: Number(v.price) }), ...(v.duration !== undefined && { duration: Number(v.duration) }) })
    await act('PUT', 'owner/guide', { step: 'services' }); next() }) }}>
    <p>{t('guideServicesText')}</p>
    <ul className="guide-services">{s.services.map(x => { const v = f[x.id], on = v?.active ?? x.active, n = i.of(x); return <li key={x.id}><Toggle label={n} on={on} onChange={active => set(x.id, { active })} />
      {on && <div className="row nowrap"><label><small>{t('price')} <bdi>{s.settings.currency}</bdi><span className="sr">{t('comma')}{n}</span></small><input type="number" inputMode="numeric" min={0} required dir="ltr" value={v?.price ?? String(x.price)} onChange={e => set(x.id, { price: e.target.value })} /></label><label><small>{t('minutesLabel')}<span className="sr">{t('comma')}{n}</span></small><input type="number" inputMode="numeric" min={5} max={480} step={5} required dir="ltr" value={v?.duration ?? String(x.duration)} onChange={e => set(x.id, { duration: e.target.value })} /></label></div>}</li> })}</ul>
    <div><Button kind="line" onClick={() => setMore(true)}><Plus size={18} />{t('addService')}</Button></div>
    {!some && <p className="notice" role="status">{t('guideOneService')}</p>}
    <div className="row sticky">{later}<Button type="submit" busy={run.busy} disabled={!some}>{t(changed ? 'guideSave' : 'guideRight')}</Button></div>{more && <ServiceSheet x={null} onClose={() => setMore(false)} />}</form>
}

function TeamStep({ next, later }: StepProps) {
  const i = useI18n(), { t } = i, { s, act } = useStaff(), run = useRun(), toast = useToast(), [edit, setEdit] = useState<StaffBarber | 'new' | null>(null), [gone, setGone] = useState<StaffBarber | null>(null), team = s.barbers.filter(b => b.active), examples = s.guide?.examples ?? []
  const remove = async (b: StaffBarber) => {
    try { await act('DELETE', 'owner/barbers/' + b.id, undefined, t('saved')) }
    // Somebody booked the example already. Their booking stays on the calendar, and nobody new can pick this barber.
    catch (e) { if ((e as Error).message !== 'hasBookings') throw e; await act('PUT', 'owner/barbers/' + b.id, { active: false }); toast(t('guideHidden')) }
  }
  return <><p>{t('guideTeamText')}</p>
    <ul className="rows">{team.map(b => { const fake = examples.includes(b.id); return <li key={b.id} className="guide-barber"><Face name={i.of(b)} photo={b.photo} size={48} /><span className="grow"><b><bdi>{i.of(b)}</bdi></b><small className={fake ? 'warn' : ''}>{fake ? t('guideExample') : t(b.hasPin ? 'hasPin' : 'noPin')}</small></span>
      {fake ? <span className="row"><Button small onClick={() => setEdit(b)}>{t('guideReal')}</Button>{team.length > 1 && <Button small kind="line" busy={run.busy} onClick={() => setGone(b)}>{t('remove')}</Button>}</span> : <button type="button" className="icon-btn" aria-label={`${t('guideEdit')}: ${i.of(b)}`} onClick={() => setEdit(b)}><Pencil size={18} /></button>}</li> })}</ul>
    <div><Button kind="line" onClick={() => setEdit('new')}><Plus size={18} />{t('addBarber')}</Button></div>
    <p className="muted">{t('guidePinHint')}</p>
    <div className="row sticky">{later}<Button disabled={examples.length > 0 || !team.length} onClick={next}>{t('next')}</Button></div>
    {edit && <BarberSheet b={edit === 'new' ? null : edit} onSaved={async () => { if (edit !== 'new' && examples.includes(edit.id)) await act('PUT', 'owner/guide', { barberId: edit.id }) }} onClose={() => setEdit(null)} />}
    {gone && <Confirm title={i.of(gone)} text={t('guideRemoveText')} yes={t('remove')} no={t('close')} onClose={() => setGone(null)} onYes={() => remove(gone)} />}</>
}

function ShareStep({ next, later }: StepProps) {
  const { t } = useI18n(), { s, act } = useStaff(), run = useRun(), toast = useToast(), url = bookingUrl(s.settings.bookingUrl), left = guideSteps.filter(x => x !== 'share' && !s.guide?.done.includes(x))
  const done = () => run(async () => { await act('PUT', 'owner/guide', { step: 'share' }); next() })
  return <>{left.length > 0 && <p className="notice">{t('guideFirst', { list: left.map(x => t(names[x])).join(t('comma')) })}</p>}
    <p>{t('guideShareText')}</p>
    <div className="guide-share"><Qr url={urlFrom(s.settings.bookingUrl, 'poster')} /><div className="stack"><Field label={t('link')} value={url} readOnly dir="ltr" onFocus={e => e.target.select()} />
      <div className="row"><Button kind="line" onClick={() => run(async () => { await navigator.clipboard.writeText(url); toast(t('copied')) })}><Copy size={18} />{t('copy')}</Button><Button kind="line" onClick={() => go('staff-shop', { code: 'tabShare' })}><Printer size={18} />{t('guidePoster')}</Button></div>
      <p className="muted">{t('guideTry')} <Link to="home">{t('guideOpen')}</Link></p></div></div>
    <section className="stack"><h3>{t('linksTitle')}</h3><Links /></section>
    <div className="row sticky">{later}<Button busy={run.busy} onClick={() => void done()}>{t('guideFinish')}</Button></div></>
}
