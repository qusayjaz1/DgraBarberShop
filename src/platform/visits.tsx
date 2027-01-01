import { ArrowRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { CustomerBooking, ShopCard, WeddingView } from '../../shared/types.ts'
import { api } from '../lib/api.ts'
import { tickets, type Ticket } from '../lib/data.tsx'
import { useI18n } from '../lib/i18n.tsx'
import { go } from '../lib/router.ts'
import { tileOf } from '../heads.ts'
import { Button, CutPic } from '../ui.tsx'
import { Status } from '../customer/my.tsx'
import { WeddingStatus } from '../customer/weddings.tsx'

type Found = { ticket: Ticket; booking?: CustomerBooking['booking']; wedding?: WeddingView }
/** Every booking made on this phone, whichever shop it is in. */
export function Visits() {
  const i = useI18n(), { t } = i, [list, setList] = useState<Found[] | null>(null), [shops, setShops] = useState<ShopCard[]>([])
  useEffect(() => {
    void api<{ shops: ShopCard[] }>('GET', 'platform/shops').then(r => setShops(r.shops)).catch(() => {})
    void Promise.all(tickets.all().map(async (ticket): Promise<Found | null> => {
      try {
        const who = { code: ticket.code, phone: ticket.phone }
        return ticket.wedding ? { ticket, wedding: await api<WeddingView>('POST', 'weddings/find', who, ticket.shop ?? '') } : { ticket, booking: (await api<CustomerBooking>('POST', 'my/find', who, ticket.shop ?? '')).booking }
      } catch (e) { if ((e as Error).message === 'notFound') tickets.drop(ticket.code); return null }
    })).then(l => setList(l.filter(x => x !== null).sort((a, b) => dateOf(b).localeCompare(dateOf(a)))))
  }, [])
  return (
    <div className="wrap narrow page">
      <h1>{t('myBookings')}</h1>
      {!list ? <p className="empty">{t('loading')}</p> : list.length ? <ul className="choices">{list.map(({ ticket, booking: b, wedding: w }) => { const shop = shops.find(x => x.id === (ticket.shop || 'main')); return (
        <li key={ticket.code}><button type="button" className="choice" onClick={() => go(w ? 'weddings' : 'my', { code: ticket.code, phone: ticket.phone }, { shop: ticket.shop || 'main' })}>
          {b?.cut && <span className="mini-tile" style={{ background: tileOf(b.cut.art) }}><CutPic cut={b.cut} fade={b.cut.fade} /></span>}
          <span className="grow"><b>{b ? i.names(b.items) : i.of(w!.pack)}</b><small className="muted num">{shop && <>{i.of(shop)}{t('comma')}</>}{i.day((b ?? w)!.date, b?.start ?? 0, { weekday: 'short', day: 'numeric', month: 'short' })}{b && <> <bdi>{i.time(b.start)}</bdi></>}</small></span>
          {b ? <Status s={b.status} /> : <WeddingStatus s={w!.status} />}<ArrowRight size={18} className="flip" /></button></li>
      ) })}</ul> : <p>{t('noVisits')}</p>}
      <div className="row"><Button onClick={() => go('shops')}>{t('findShop')}</Button></div>
    </div>
  )
}
const dateOf = (f: Found) => (f.booking ?? f.wedding)!.date
