import { Check } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { planFor } from '../../shared/plans.ts'
import type { Per, PlanId, ShopKind } from '../../shared/types.ts'
import { api, setToken } from '../lib/api.ts'
import { useI18n } from '../lib/i18n.tsx'
import { go, handoff } from '../lib/router.ts'
import { Button, CutPic, Field, MiniPole, useRun } from '../ui.tsx'
import { PerPick, PlanChoices, usePlans } from './plan-bits.tsx'

const arts = ['quiff', 'curls', 'full']
export const kinds: ShopKind[] = ['shop', 'solo', 'wedding']
export function Join() {
  const { data: plans } = usePlans(), start = useMemo(() => handoff, []), [picked, setPicked] = useState<PlanId | ''>(start.plan ?? ''), [per, setPer] = useState<Per>(start.per ?? 'month')
  const { t, lang } = useI18n(), run = useRun(), form = useRef<HTMLFormElement>(null), [kind, setKind] = useState<ShopKind>(start.plan === 'solo' ? 'solo' : 'shop'), [f, setF] = useState({ name: '', area: '', owner: '', barber: '', phone: '', pin: '' }), [tried, setTried] = useState(false)
  const field = (k: keyof typeof f) => ({ value: f[k], onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }) }), alone = kind !== 'shop', barber = alone ? f.owner : f.barber
  const bad = { name: !f.name.trim(), owner: !f.owner.trim(), barber: !barber.trim(), phone: f.phone.replace(/\D/g, '').length < 9, pin: f.pin.length < 6 }
  // Until one is picked, the plan follows what they are opening.
  const plan = picked || planFor(kind)
  const send = () => {
    setTried(true)
    if (Object.values(bad).some(Boolean)) { setTimeout(() => form.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus()); return }
    void run(async () => { const r = await api<{ shop: string; token: string }>('POST', 'platform/join', { ...f, barber, kind, lang, plan, per }); setToken(r.token, r.shop); go('staff', {}, { shop: r.shop }) })
  }
  return (
    <div className="wrap queue-join page">
      <div className="join-say"><h1>{t('joinTitle')}</h1><ul className="join-points">{(['joinPoint1', 'joinPoint2', 'joinPoint3', 'joinPoint4'] as const).map(k => <li key={k}><Check size={20} aria-hidden="true" />{t(k)}</li>)}</ul>
        <div className="join-window" aria-hidden="true"><small>{t('shopWindow')}</small><span className="front-window"><MiniPole on={!!f.name.trim()} />{[0, 1, 2].map((c, k) => <span key={c} className="front-pane">{k === 0 && barber.trim() ? <b>{[...barber.trim()][0]}</b> : <CutPic cut={{ art: arts[k] }} />}</span>)}</span><span className="front-name"><b><bdi>{f.name.trim() || t('yourShop')}</bdi></b></span><span className="muted"><bdi>{f.area.trim() || t('areaLabel')}</bdi></span></div></div>
      <form ref={form} className="stack" noValidate onSubmit={e => { e.preventDefault(); send() }}>
        <fieldset><legend>{t('whatAreYou')}</legend><div className="choices">{kinds.map(k => <button key={k} type="button" className="choice" aria-pressed={kind === k} onClick={() => setKind(k)}><span className="tick">{kind === k && <Check size={16} />}</span><span className="grow"><b>{t(`kind_${k}`)}</b><small className="muted">{t(`kindHint_${k}`)}</small></span></button>)}</div></fieldset>
        {plans && <fieldset className="stack"><legend>{t('yourPlan')}</legend>{plans.set && <PerPick value={per} onChange={setPer} />}<PlanChoices plans={plans} value={plan} per={per} onPick={setPicked} />{plans.trialDays > 0 && <p className="muted num">{t('trialFree', { n: plans.trialDays })} {t('noCharge')}</p>}</fieldset>}
        <Field label={t(alone ? 'pageName' : 'shopName')} {...field('name')} dir="auto" maxLength={40} error={tried && bad.name ? t('e_name') : ''} />
        <Field label={t('areaLabel')} {...field('area')} dir="auto" maxLength={40} hint={t('areaHint')} />
        <Field label={t('yourName')} {...field('owner')} dir="auto" maxLength={40} autoComplete="name" error={tried && bad.owner ? t('e_name') : ''} />
        {!alone && <Field label={t('firstBarber')} {...field('barber')} dir="auto" maxLength={40} hint={t('firstBarberHint')} error={tried && bad.barber ? t('e_name') : ''} />}
        <Field label={t('phone')} {...field('phone')} type="tel" autoComplete="tel" dir="ltr" hint={t('joinPhoneHint')} error={tried && bad.phone ? t('e_phone') : ''} />
        <Field label={t('choosePin')} type="password" inputMode="numeric" autoComplete="new-password" dir="ltr" maxLength={12} value={f.pin} onChange={e => setF({ ...f, pin: e.target.value.replace(/\D/g, '') })} hint={t('e_pinShort')} error={tried && bad.pin ? t('e_pinShort') : ''} />
        <Button type="submit" busy={run.busy}>{t('sendJoin')}</Button><p className="muted">{t('joinNext')}</p>
      </form>
    </div>
  )
}
