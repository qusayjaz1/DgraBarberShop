import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import { useI18n } from '../lib/i18n.tsx'
import { go } from '../lib/router.ts'
import { Wordmark } from '../logo.tsx'
import { ease } from '../ui.tsx'
import { bookingUrl } from '../lib/links.ts'
import { Qr } from './qr.tsx'
import { useStaff } from './state.tsx'

/** Strangers read this from the sofa, so it says a first name and nothing else about anyone. */
export const firstName = (n: string) => n.trim().split(/\s+/)[0]

const tints = ['wine', 'brass', 'green', 'teal']
export function Screen() {
  const i = useI18n(), { t } = i, { s } = useStaff(), today = s.bookings.filter(b => b.date === s.today)
  return (
    <main className="tv">
      <header><Wordmark name={i.text(s.settings, 'shopName')} size={44} /><time className="num">{i.time(s.now)}</time><button type="button" className="icon-btn" aria-label={t('close')} onClick={() => go('staff-shop')}><X size={24} /></button></header>
      <ul className="tv-chairs">{s.barbers.filter(b => b.active).map((b, k) => { const on = today.find(x => x.barberId === b.id && x.status === 'inChair'), next = today.filter(x => x.barberId === b.id && x.status === 'booked').sort((a, z) => a.start - z.start)[0]; return (
        <li key={b.id}>{b.photo && <img src={b.photo} alt="" className={`tint-${tints[k % 4]}`} />}<div><span>{i.of(b)}</span><strong>{on ? <bdi>{firstName(on.name)}</bdi> : t('chairFree')}</strong>{next && <small className="num">{i.time(next.start)} <bdi>{firstName(next.name)}</bdi></small>}</div></li>
      ) })}</ul>
      <section className="tv-line"><h1>{t('nextInLine')}</h1>{s.queue.length ? <ol><AnimatePresence initial={false}>{s.queue.slice(0, 5).map((e, k) => <motion.li key={e.id} layout initial={{ opacity: 0, x: i.rtl ? -40 : 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: .4, ease }} className={e.status === 'called' ? 'called' : ''}><b className="num">{k + 1}</b><bdi>{firstName(e.name)}</bdi>{e.status === 'called' && <em>{t('calledTag')}</em>}</motion.li>)}</AnimatePresence></ol> : <p>{t('queueEmpty')}</p>}</section>
      <aside><Qr url={bookingUrl(s.settings.bookingUrl)} /><p>{t('scanToJoin')}</p></aside>
    </main>
  )
}
