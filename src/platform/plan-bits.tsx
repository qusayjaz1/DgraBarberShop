import { Check } from 'lucide-react'
import { priceOf, saving } from '../../shared/plans.ts'
import type { Per, PlanId, PlanPrice, Plans } from '../../shared/types.ts'
import { api } from '../lib/api.ts'
import { usePoll } from '../lib/data.tsx'
import { useI18n } from '../lib/i18n.tsx'
import { Segments } from '../ui.tsx'

export type OpenPlans = Omit<Plans, 'how'>
export const usePlans = () => usePoll(() => api<OpenPlans>('GET', 'platform/plans'), 600_000, [])
export const PerPick = ({ value, onChange }: { value: Per; onChange: (v: Per) => void }) => { const { t } = useI18n(); return <Segments label={t('howOften')} value={value} onChange={onChange} options={[{ value: 'month', label: t('perMonth') }, { value: 'year', label: t('perYear') }]} /> }
export function PlanSize({ p }: { p: PlanPrice }) { const { t } = useI18n(); return <>{p.barbers === 1 ? t('planOne') : p.barbers ? t('planUpTo', { n: p.barbers }) : t('planAny')}</> }
/** "₪149 a month", or that there is no price yet. */
export function usePlanPrice() { const { t, money } = useI18n(); return (plans: { currency: string; list: PlanPrice[] }, id: PlanId, per: Per) => { const n = priceOf(plans as Plans, id)[per]; return n ? t(per === 'year' ? 'aYear' : 'aMonth', { n: money(n, plans.currency) }) : t('askPrice2') } }

/** The three sizes as a list to pick one from. */
export function PlanChoices({ plans, value, per, onPick }: { plans: { currency: string; list: PlanPrice[] }; value: PlanId; per: Per; onPick: (id: PlanId) => void }) {
  const { t, money } = useI18n(), price = usePlanPrice()
  return <div className="choices">{plans.list.map(p => <button key={p.id} type="button" className="choice" aria-pressed={value === p.id} onClick={() => onPick(p.id)}><span className="tick">{value === p.id && <Check size={16} />}</span><span className="grow"><b>{t(`plan_${p.id}`)}</b><small className="muted"><PlanSize p={p} /></small></span><span className="plan-row num"><strong>{price(plans, p.id, per)}</strong>{per === 'year' && saving(p) > 0 && <small className="muted">{t('youSave', { n: money(saving(p), plans.currency) })}</small>}</span></button>)}</div>
}
