import { useMemo, useState } from 'react'
import type { WeddingShop } from '../../shared/types.ts'
import { api } from '../lib/api.ts'
import { usePoll } from '../lib/data.tsx'
import { useI18n } from '../lib/i18n.tsx'
import { go } from '../lib/router.ts'
import { PackageLine } from '../customer/weddings.tsx'
import { Button, Face, Field, Select } from '../ui.tsx'

/** Barbers who do weddings, in every shop, with who is still free on the day. */
export function Grooms() {
  const i = useI18n(), { t } = i, [date, setDate] = useState(''), [place, setPlace] = useState(''), { data, error, refresh } = usePoll(() => api<WeddingShop[]>('GET', 'platform/weddings' + (date ? '?date=' + date : '')), 120_000, [date])
  const free = (x: WeddingShop) => x.barbers.filter(b => b.free !== false).length
  const list = useMemo(() => (data ?? []).filter(x => !place || x.packages.some(p => p.place === place || p.place === 'both')).sort((a, b) => Number(!free(a)) - Number(!free(b)) || a.shop.weddingFrom - b.shop.weddingFrom), [data, place])
  return (
    <>
      <section className="finder groom"><h1>{t('groomsTitle')}</h1>
        <div className="finder-in"><p className="lead">{t('groomsLead')}</p><div className="finder-by"><Field label={t('weddingDate')} type="date" min={data?.[0]?.shop.today} value={date} onChange={e => setDate(e.target.value)} hint={t('groomDateHint')} /><Select label={t('where')} value={place} onChange={setPlace} options={[{ value: '', label: t('shopOrHome') }, { value: 'shop', label: t('atShop') }, { value: 'away', label: t('atHome') }]} /></div></div></section>
      {!data ? <section className="street"><p role="status">{t(error ? 'e_network' : 'loading')}</p>{error && <Button kind="line" onClick={() => void refresh()}>{t('tryAgain')}</Button>}</section>
        : !list.length ? <section className="street"><p className="empty">{t('noGrooms')}</p></section>
        : list.map(x => <section key={x.shop.id} className="street groom-shop">
          <div className="groom-who"><h2>{i.of(x.shop)}</h2><p className="muted">{[i.text(x.shop, 'area'), x.shop.rating.count > 0 && t('reviewsCount', { a: x.shop.rating.average, n: x.shop.rating.count })].filter(Boolean).join(t('comma'))}</p>
            <ul className="groom-team">{x.barbers.map(b => <li key={b.id} className={b.free === false ? 'busy' : ''}><Face name={i.of(b)} photo={b.photo} size={52} /><span><b>{i.of(b)}</b><small className="muted">{b.free === null ? i.text(b, 'specialty') : t(b.free ? 'freeThatDay' : 'takenThatDay')}</small></span></li>)}</ul></div>
          <ul className="groom-packs">{x.packages.map(p => <li key={p.id}><span className="grow"><b>{i.of(p)}</b><PackageLine p={p} currency={x.shop.currency} /></span><strong className="num">{i.money(p.price, x.shop.currency)}</strong><Button small kind="line" aria-label={`${t('askPrice')}: ${i.of(p)}`} onClick={() => go('weddings', { date, packageId: p.id }, { shop: x.shop.id })}>{t('askPrice')}</Button></li>)}</ul>
        </section>)}
    </>
  )
}
