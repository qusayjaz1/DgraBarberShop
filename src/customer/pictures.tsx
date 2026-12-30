import { Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { CustomerBooking, Pictures } from '../../shared/types.ts'
import { api } from '../lib/api.ts'
import { useShop } from '../lib/data.tsx'
import { useI18n } from '../lib/i18n.tsx'
import { shrinkPerson } from '../lib/photo.ts'
import { go } from '../lib/router.ts'
import { Pic, PhotoPick } from '../photo.tsx'
import { Button, Confirm, useRun, useToast } from '../ui.tsx'

/** One picture of the cut they want. Empty when there is none. */
export function PicturePick({ value, onPick }: { value: string; onPick: (data: string) => void | Promise<void> }) {
  const { t } = useI18n(), run = useRun()
  return (
    <section className="stack picture" aria-label={t('picTitle')}><div><h2 className="sub">{t('picTitle')}</h2><p className="muted">{t('picHint')}</p></div>
      <div className="row">{value && <Pic src={value} label={t('picTitle')} />}<PhotoPick label={t(value ? 'picChange' : 'picAdd')} busy={run.busy} onFile={f => void run(async () => onPick(await shrinkPerson(f)))} />{value && <Button kind="quiet" busy={run.busy} onClick={() => run(async () => onPick(''))}>{t('remove')}</Button>}</div></section>
  )
}

/** On a booking of their own: the picture they sent while it is ahead, and the cuts their barbers saved. */
export function MyPictures({ data, onChange }: { data: CustomerBooking; onChange: (r: CustomerBooking) => void }) {
  const i = useI18n(), { t } = i, { config: c } = useShop(), toast = useToast(), b = data.booking, who = { code: b.code, phone: b.phone }
  const [p, setP] = useState<Pictures | null>(null), [gone, setGone] = useState(''), ahead = b.status === 'booked'
  useEffect(() => { if (data.picture || data.cuts) void api<Pictures>('POST', 'my/pictures', who).then(setP).catch(() => {}); else setP(null) }, [data.picture, data.cuts])
  return <>
    {ahead && (!data.picture || p) && <div className="panel"><PicturePick value={data.picture ? p?.wanted ?? '' : ''} onPick={async d => { const r = await api<CustomerBooking>('POST', 'my/picture', { ...who, data: d }); setP({ cuts: p?.cuts ?? [], wanted: d }); onChange(r); toast(t('saved')) }} /></div>}
    {data.cuts > 0 && p && p.cuts.length > 0 && <section className="panel stack" aria-label={t('myCuts')}><div><h2>{t('myCuts')}</h2><p className="muted">{t('myCutsHint')}</p></div>
      <ul className="cuts">{p.cuts.map(x => { const day = i.date(x.date, { day: 'numeric', month: 'short', year: 'numeric' }), barber = i.of(c.barbers.find(y => y.id === x.barberId)); return <li key={x.id}><Pic src={x.image} label={`${t('myCuts')}${t('comma')}${day}`} />
        <span className="grow"><b className="num">{day}</b>{barber && <small className="muted"><bdi>{barber}</bdi></small>}<Button small kind="line" onClick={() => go('book', { styleId: x.styleId, fade: x.fade, serviceIds: x.serviceIds, barberId: x.barberId })}>{t('sameAgain')}</Button></span>
        <button type="button" className="icon-btn" aria-label={`${t('remove')}${t('comma')}${day}`} onClick={() => setGone(x.id)}><Trash2 size={18} /></button></li> })}</ul></section>}
    {gone && <Confirm title={t('cutDrop')} text={t('cutDropText')} yes={t('remove')} no={t('keep')} onClose={() => setGone('')} onYes={async () => { onChange(await api<CustomerBooking>('POST', 'my/cut/off', { ...who, id: gone })); setP(x => x && { ...x, cuts: x.cuts.filter(y => y.id !== gone) }) }} />}
  </>
}
