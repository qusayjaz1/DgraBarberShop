import { motion } from 'motion/react'
import { Flag } from 'lucide-react'
import { useI18n } from '../lib/i18n.tsx'
import { ease, Face } from '../ui.tsx'
import { useStaff } from './state.tsx'

/** How the month goes, for everyone the owner set a goal for. A barber only gets their own. */
export function GoalCard() {
  const i = useI18n(), { t } = i, { s, owner } = useStaff(), money = (n: number) => i.money(n, s.settings.currency)
  if (!s.goals.length) return null
  return (
    <section className="stack"><h2>{t('goalTitle')}</h2>
      <ul className="goals">{s.goals.map(g => { const b = s.barbers.find(x => x.id === g.barberId), part = Math.min(1, g.made / g.goal); return (
        <li key={g.barberId}>{owner && <Face name={i.of(b)} photo={b?.photo} size={44} />}<div className="grow">
          <p className="row between">{owner && <b>{i.of(b)}</b>}<span className="num"><b>{money(g.made)}</b> {t('goalFrom', { n: money(g.goal) })}</span></p>
          <div className="goal-bar" role="progressbar" aria-label={`${t('goalTitle')}${t('comma')}${i.of(b)}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(part * 100)}><motion.i initial={{ scaleX: 0 }} animate={{ scaleX: part }} transition={{ duration: .6, ease }} /></div>
          <p className="muted small">{g.left === 0 ? <><Flag size={15} aria-hidden="true" /> {t('goalDone')}</> : g.days ? t('goalLeft', { k: money(g.left), p: money(g.perDay), n: g.days }) : t('goalNoDays', { k: money(g.left) })}</p></div></li>
      ) })}</ul></section>
  )
}
