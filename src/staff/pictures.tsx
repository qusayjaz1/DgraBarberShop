import { Images, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { Booking, Pictures } from '../../shared/types.ts'
import { api } from '../lib/api.ts'
import { useI18n } from '../lib/i18n.tsx'
import { shrinkPerson } from '../lib/photo.ts'
import { Pic, PhotoPick } from '../photo.tsx'
import { Button, Confirm, useRun, useToast } from '../ui.tsx'
import { CardSheet } from './card.tsx'
import { useStaff } from './state.tsx'

/** What this client showed, and how their cuts looked when they left. With a booking in the chair or done, the cut can be saved. */
export function ClientPictures({ customerId, b }: { customerId: string; b?: Booking }) {
  const i = useI18n(), { t } = i, { s, owner, act } = useStaff(), run = useRun(), toast = useToast(), [p, setP] = useState<Pictures | null>(null), [gone, setGone] = useState(''), [card, setCard] = useState(false), c = s.customers.find(x => x.id === customerId)
  const any = !!b?.picture || !!c?.cuts?.length, load = useCallback(async () => setP(await api<Pictures>('GET', b ? 'staff/pictures/' + b.id : 'staff/cuts/' + customerId)), [b?.id, customerId])
  useEffect(() => { if (any) void load().catch(() => {}); else setP(null) }, [any, b?.picture, load])
  const save = b && c && (b.status === 'inChair' || b.status === 'done')
  if (!save && !p?.wanted && !p?.cuts.length) return null
  return <>
    {p?.wanted && <section className="wanted"><Pic src={p.wanted} label={t('picWanted')} /><b>{t('picWanted')}</b></section>}
    {(save || !!p?.cuts.length) && <section className="stack"><h3>{t('savedCuts')}</h3>
      {!!p?.cuts.length && <ul className="cuts small">{p.cuts.map(x => { const day = i.date(x.date, { day: 'numeric', month: 'short', year: 'numeric' }); return <li key={x.id}><Pic src={x.image} label={`${t('savedCuts')}${t('comma')}${day}`} /><small className="num">{day}</small>{(owner || x.barberId === s.session.barberId) && <button type="button" className="icon-btn" aria-label={`${t('remove')}${t('comma')}${day}`} onClick={() => setGone(x.id)}><Trash2 size={18} /></button>}</li> })}</ul>}
      {save && <><div className="row"><PhotoPick label={t(p?.cuts.some(x => x.date === b.date) ? 'picChange' : 'saveCut')} busy={run.busy} onFile={f => void run(async () => { await act('POST', `staff/bookings/${b.id}/cut`, { data: await shrinkPerson(f) }); await load(); toast(t('saved')) })} /><Button kind="line" onClick={() => setCard(true)}><Images size={18} />{t('picCard')}</Button></div><p className="muted small">{t('saveCutHint')}</p></>}</section>}
    {card && <CardSheet saved={p?.cuts.find(x => x.date === b?.date)?.image} onClose={() => setCard(false)} />}
    {gone && <Confirm title={t('cutDrop')} text={t('cutDropText')} yes={t('remove')} no={t('keep')} onClose={() => setGone('')} onYes={async () => { await act('DELETE', `staff/cuts/${customerId}/${gone}`); await load() }} />}
  </>
}
