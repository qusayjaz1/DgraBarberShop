import { Check } from 'lucide-react'
import { useState } from 'react'
import { saving } from '../../shared/plans.ts'
import type { Per, PlanId } from '../../shared/types.ts'
import { useI18n } from '../lib/i18n.tsx'
import { go } from '../lib/router.ts'
import { Button, CutPic, MiniPole } from '../ui.tsx'
import { PerPick, PlanSize, usePlans } from './plan-bits.tsx'

/** Who stands in the window of each size. */
const crew: Record<PlanId, string[]> = { solo: ['quiff'], shop: ['fade', 'curls', 'full'], house: ['crop', 'side', 'afro', 'slick', 'knot'] }
const inside = ['planIn1', 'planIn2', 'planIn3', 'planIn4', 'planIn5', 'planIn6', 'planIn7', 'planIn8'] as const
export function PlansPage() {
  const { t, money } = useI18n(), { data: plans, error, refresh } = usePlans(), [per, setPer] = useState<Per>('month')
  return (
    <div className="wrap plans">
      <section className="plan-say"><h1>{t('plansTitle')}</h1><p className="lead">{t('plansLead')}</p>
        {plans && <div className="row">{plans.set && <PerPick value={per} onChange={setPer} />}{plans.trialDays > 0 && <p className="plan-free num">{t('trialFree', { n: plans.trialDays })}</p>}</div>}</section>
      {plans ? <ul className="plan-list">{plans.list.map(p => { const n = p[per]; return (
        <li key={p.id} className="plan-card">
          <span className="front-window" aria-hidden="true" style={{ '--crew': crew[p.id].length } as React.CSSProperties}><MiniPole on />{crew[p.id].map(art => <span key={art} className="front-pane"><CutPic cut={{ art }} /></span>)}</span>
          <h2>{t(`plan_${p.id}`)}</h2><p className="muted"><PlanSize p={p} /></p>
          {n > 0 ? <p className="plan-price num"><strong>{money(n, plans.currency)}</strong> <span>{t(per === 'year' ? 'everyYear' : 'everyMonth')}</span></p> : <p className="plan-price"><span>{t('askPrice2')}</span></p>}
          {n > 0 && <p className="muted num plan-save">{per === 'year' ? saving(p) > 0 && t('youSave', { n: money(saving(p), plans.currency) }) : saving(p) > 0 && t('orYear', { n: money(p.year, plans.currency) })}</p>}
          <Button kind={p.id === 'shop' ? 'main' : 'line'} aria-label={`${t('startWith')}: ${t(`plan_${p.id}`)}`} onClick={() => go('join', { plan: p.id, per })}>{t('startWith')}</Button>
        </li>
      ) })}</ul> : <p className="empty">{error ? t('e_network') : t('loading')}{error && <Button kind="line" onClick={() => void refresh()}>{t('tryAgain')}</Button>}</p>}
      <section className="plan-all"><h2>{t('plansAll')}</h2><ul className="join-points">{inside.map(k => <li key={k}><Check size={20} aria-hidden="true" />{t(k)}</li>)}</ul></section>
      <section className="plan-all"><h2>{t('plansHow')}</h2><ol className="plan-steps"><li>{t('planStep1')}</li><li>{t('planStep2')}</li><li>{t('planStep3')}</li></ol></section>
    </div>
  )
}
