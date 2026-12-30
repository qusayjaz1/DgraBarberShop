import type { QuietHours } from '../../shared/types.ts'
import { hhmm } from '../../shared/time.ts'
import { useI18n } from '../lib/i18n.tsx'

/** "Sun – Thu, Sat": days in a row are told as one. */
export const useDays = () => {
  const { date, t } = useI18n(), name = (d: number) => date(`2026-02-0${d + 1}`, { weekday: 'short' })
  return (days: number[]) => {
    const runs: number[][] = []
    for (const d of days) { const last = runs.at(-1); if (last && last.at(-1)! + 1 === d) last.push(d); else runs.push([d]) }
    return days.length === 7 ? t('everyDay') : runs.map(r => r.length > 2 ? `${name(r[0])} – ${name(r.at(-1)!)}` : r.map(name).join(t('comma'))).join(t('comma'))
  }
}
/** The hours that cost less, for the front page. */
export function QuietList({ list }: { list: QuietHours[] }) {
  const { t } = useI18n(), days = useDays()
  return <div className="packs"><h3>{t('quiet')}</h3><ul>{list.map((q, k) => <li key={k}><span>{days(q.days)} <bdi dir="ltr" className="num">{hhmm(q.start)}–{hhmm(q.end)}</bdi></span><b className="num">{t('percentOff', { n: q.percent })}</b></li>)}</ul><p className="muted">{t('quietWhere')}</p></div>
}
/** A price, and what it would be at another hour. */
export function Price({ price, full, money }: { price: number; full?: number; money: (n: number) => string }) {
  const { t } = useI18n()
  return <span className="num">{full !== undefined && full > price && <><s className="muted" aria-hidden="true">{money(full)}</s> </>}{money(price)}{full !== undefined && full > price && <span className="sr"> {t('instead', { n: money(full) })}</span>}</span>
}
