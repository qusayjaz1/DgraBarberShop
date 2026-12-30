import { MessageCircle } from 'lucide-react'
import { useState } from 'react'
import { BEHIND, behindOn } from '../../shared/late.ts'
import type { BehindClient, StaffBarber } from '../../shared/types.ts'
import { api } from '../lib/api.ts'
import { useI18n } from '../lib/i18n.tsx'
import { Button, Select, Sheet } from '../ui.tsx'
import { useAct, useStaff, whatsappLink } from './state.tsx'

/** A chair that runs behind: the barber says how far, and the next clients hear it before they leave home. */
export function BehindSheet({ team, onClose }: { team: StaffBarber[]; onClose: () => void }) {
  const i = useI18n(), { t } = i, { s, refresh } = useStaff(), act = useAct()
  /** How long the client in the chair is over their time, as the nearest step. */
  const over = (id: string) => { const on = s.bookings.find(b => b.barberId === id && b.date === s.today && b.status === 'inChair'), late = on ? s.now - on.end : 0; return late > 0 ? BEHIND.find(n => n >= late) ?? BEHIND.at(-1)! : 0 }
  const now = (id: string) => behindOn(team.find(b => b.id === id), s.today), [barberId, setBarber] = useState(() => [...team].sort((a, b) => over(b.id) - over(a.id))[0].id), [minutes, setMinutes] = useState(() => now(barberId) || over(barberId)), [list, setList] = useState<BehindClient[] | null>(null)
  const pick = (id: string) => { setBarber(id); setMinutes(now(id) || over(id)) }
  const save = (n: number) => act.run(async () => { const r = await api<{ clients: BehindClient[] }>('POST', 'staff/behind', { barberId, minutes: n }); setList(r.clients); await refresh() })
  if (list) return (
    <Sheet title={t('behindBtn')} onClose={onClose}><p role="status">{t(list.length ? 'behindDone' : 'behindNone')}</p>
      {list.length > 0 && <ul className="rows">{list.map(c => <li key={c.id} className="row between told"><span className="grow"><b><bdi>{c.name}</bdi></b> <span className="num muted">{i.time(c.start)}</span><small className="muted">{t(c.told ? 'behindKnows' : 'behindWrite')}</small></span>{!c.told && <a className="btn btn-line btn-small" href={whatsappLink(c.customerId, c.text)} target="_blank" rel="noreferrer"><MessageCircle size={16} />{t('whatsapp')}</a>}</li>)}</ul>}
      <div className="row end"><Button onClick={onClose}>{t('close')}</Button></div></Sheet>
  )
  return (
    <Sheet title={t('behindTitle')} onClose={onClose}><p className="muted">{t('behindText')}</p>
      {team.length > 1 && <Select label={t('barber')} value={barberId} onChange={pick} options={team.map(b => ({ value: b.id, label: i.of(b) }))} />}
      <div className="row chips" role="group" aria-label={t('behindTitle')}>{BEHIND.map(n => <button key={n} type="button" className="chip num" aria-pressed={minutes === n} onClick={() => setMinutes(n)}>{t('minShort', { n })}</button>)}</div>
      <div className="row end">{now(barberId) > 0 && <Button kind="line" busy={act.busy} onClick={() => void save(0)}>{t('behindOver')}</Button>}<Button busy={act.busy} disabled={!minutes} onClick={() => void save(minutes)}>{t('behindTell')}</Button></div></Sheet>
  )
}
