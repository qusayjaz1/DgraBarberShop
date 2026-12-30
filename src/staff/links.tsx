import { Copy } from 'lucide-react'
import { motion } from 'motion/react'
import type { Report } from '../../shared/types.ts'
import { addDays } from '../../shared/time.ts'
import { vias } from '../../shared/via.ts'
import { api } from '../lib/api.ts'
import { usePoll } from '../lib/data.tsx'
import { useI18n } from '../lib/i18n.tsx'
import { Button, ease, useRun, useToast } from '../ui.tsx'
import { urlFrom } from '../lib/links.ts'
import { useStaff } from './state.tsx'

/** The booking link for each place people look for the shop, and where to paste it. */
export function Links() {
  const { t } = useI18n(), { s } = useStaff(), run = useRun(), toast = useToast()
  return <ul className="links">{([['google', 'Google', 'linkGoogle'], ['instagram', 'Instagram', 'linkInstagram']] as const).map(([via, name, how]) => <li key={via}><span className="grow"><b>{name}</b><small className="muted">{t(how)}</small></span><Button small kind="line" aria-label={`${t('copyLink')}${t('comma')}${name}`} onClick={() => run(async () => { await navigator.clipboard.writeText(urlFrom(s.settings.bookingUrl, via)); toast(t('copied')) })}><Copy size={16} />{t('copyLink')}</Button></li>)}</ul>
}

const names = { poster: 'viaPoster', friend: 'viaFriend', card: 'viaCard', back: 'viaBack', other: 'viaOther' } as const
/** Online visits of the last weeks and the next ones, by the link they were booked through. */
export function Sources() {
  const { t } = useI18n(), { s } = useStaff(), from = addDays(s.today, -29), to = addDays(s.today, Math.min(330, Math.max(30, s.settings.daysAhead)))
  const { data: r } = usePoll(() => api<Report>('GET', `staff/report?from=${from}&to=${to}`), 60_000, [from, to])
  if (!r) return null
  const most = Math.max(1, ...Object.values(r.byVia))
  return <section className="stack"><div><h2 className="later">{t('viaTitle')}</h2><p className="muted">{t('viaHint')}</p></div><ul className="ranks">{[...vias, 'other' as const].map(k => <li key={k}><span>{k === 'google' ? 'Google' : k === 'instagram' ? 'Instagram' : t(names[k])}</span><span className="num">{r.byVia[k]}</span><i><motion.b initial={{ scaleX: 0 }} animate={{ scaleX: r.byVia[k] / most }} transition={{ duration: .5, ease }} /></i></li>)}</ul></section>
}
