import { Heart, LocateFixed, Search, Star } from 'lucide-react'
import { useDeferredValue, useMemo, useState } from 'react'
import type { ShopCard } from '../../shared/types.ts'
import { arrange, howFar, type SortBy, type Spot } from '../../shared/find.ts'
import { addDays, hhmm } from '../../shared/time.ts'
import { api } from '../lib/api.ts'
import { favourites, usePoll } from '../lib/data.tsx'
import { useI18n } from '../lib/i18n.tsx'
import { Button, CutPic, Field, Link, MiniPole, Select, useRun } from '../ui.tsx'
import { usePlans } from './plan-bits.tsx'

export const useShops = () => usePoll(() => api<{ shops: ShopCard[]; needsAdmin: boolean }>('GET', 'platform/shops'), 60_000, [])
/** Asks the browser where the person is. Only this page ever sees the answer. */
export const whereAmI = () => new Promise<Spot>((ok, no) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lng: p.coords.longitude }), () => no(new Error('place')), { timeout: 10_000, maximumAge: 300_000 }) : no(new Error('place')))
export const useDay = () => { const { t, date } = useI18n(); return (d: string, today: string) => d === today ? t('today') : d === addDays(today, 1) ? t('tomorrow') : date(d, { weekday: 'short', day: 'numeric', month: 'short' }) }

export function Shops() {
  const i = useI18n(), { t } = i, { data, error, refresh } = useShops(), run = useRun()
  const [text, setText] = useState(''), q = useDeferredValue(text), [area, setArea] = useState(''), [sort, setSort] = useState<SortBy>('soonest'), [here, setHere] = useState<Spot | null>(null), [on, setOn] = useState({ open: false, queue: false, weddings: false, mine: false }), [favs, setFavs] = useState(favourites.all)
  const all = data?.shops ?? [], areas = useMemo(() => [...new Map(all.filter(x => x.area).map(x => [x.area, i.text(x, 'area')]))].sort((a, b) => a[1].localeCompare(b[1])), [all, i.lang])
  const list = useMemo(() => arrange(all, { q, area, sort, here, open: on.open, queue: on.queue, weddings: on.weddings, favourites: on.mine ? favs : undefined }), [all, q, area, sort, here, on, favs])
  const chip = (k: keyof typeof on, label: string) => <button type="button" className="chip" aria-pressed={on[k]} onClick={() => setOn(o => ({ ...o, [k]: !o[k] }))}>{label}</button>
  const near = () => run(async () => { setHere(await whereAmI()); setSort('near') })
  const clear = () => { setText(''); setArea(''); setOn({ open: false, queue: false, weddings: false, mine: false }) }
  return (
    <>
      <section className="finder">
        <h1>{t('findShop')}</h1>
        <div className="finder-in">
          <div className="finder-q"><Search size={22} aria-hidden="true" /><input type="search" aria-label={t('findHint')} placeholder={t('findHint')} value={text} dir="auto" onChange={e => setText(e.target.value)} enterKeyHint="search" /></div>
          <div className="finder-by"><Select label={t('where')} value={area} onChange={setArea} options={[{ value: '', label: t('everywhere') }, ...areas.map(([value, label]) => ({ value, label }))]} />
            <Select label={t('sortBy')} value={sort} onChange={v => v === 'near' && !here ? void near() : setSort(v as SortBy)} options={[{ value: 'soonest', label: t('sortSoonest') }, { value: 'rating', label: t('sortRating') }, { value: 'price', label: t('sortPrice') }, { value: 'near', label: t('sortNear') }]} /></div>
          <div className="row chips">{chip('open', t('openNow'))}{chip('queue', t('walkInNow'))}{chip('weddings', t('weddings'))}{chip('mine', t('favourites'))}{!here && <Button kind="line" small busy={run.busy} onClick={() => void near()}><LocateFixed size={17} />{t('nearMe')}</Button>}</div>
        </div>
      </section>
      <section className="street" aria-busy={!data}>
        <p className="muted" role="status">{data ? t('nShops', { n: list.length }) : error ? t('e_network') : t('loading')}</p>
        {error && !data && <Button kind="line" onClick={() => void refresh()}>{t('tryAgain')}</Button>}
        {data && !list.length ? <div className="empty"><p>{t(on.mine && !favs.length ? 'noFavourites' : 'noShops')}</p><Button kind="line" onClick={clear}>{t('clearSearch')}</Button></div>
          : <ul className="fronts">{list.map(x => <Front key={x.id} x={x} here={here} fav={favs.includes(x.id)} onFav={() => setFavs(favourites.flip(x.id))} />)}</ul>}
      </section>
      <JoinBand />
    </>
  )
}

/** The way in for barbers, at the foot of the main page. */
export function JoinBand() {
  const { t, money } = useI18n(), { data } = usePlans(), from = data?.set ? Math.min(...data.list.map(p => p.month)) : 0
  return <section className="join-band"><div><h2>{t('joinTitle')}</h2><p>{t('joinLead')}{from > 0 && <> {t('planFrom', { n: money(from, data!.currency) })}</>}</p></div><Link to="plans" className="btn btn-light">{t('seePlans')}</Link></section>
}

const walls = ['wine', 'teal', 'brass', 'green', 'plum']
/** A shop as you would see it from the street in the evening: the light is on when it is open, its team stands in the window, and the pole by the door turns. */
function Front({ x, here, fav, onFav }: { x: ShopCard; here: Spot | null; fav: boolean; onFav: () => void }) {
  const i = useI18n(), { t } = i, day = useDay(), km = howFar(x, here), money = (n: number) => i.money(n, x.currency), panes = [...x.faces.slice(0, 3).map(f => ({ face: f, art: '' })), ...x.art.map(art => ({ face: null, art }))].slice(0, 3)
  return (
    <li className={x.open ? 'front' : 'front shut'} style={{ '--wall': `var(--${walls[[...x.id].reduce((n, c) => n + c.charCodeAt(0), 0) % walls.length]})` } as React.CSSProperties}>
      <Link to="home" at={{ shop: x.id }} className="front-link">
        <span className="front-window"><MiniPole on={x.open} />{panes.map(({ face, art }, k) => <span key={k} className="front-pane">{face ? face.photo ? <img src={face.photo} alt="" loading="lazy" /> : <b aria-hidden="true">{[...i.of(face)][0]}</b> : <CutPic cut={{ art }} />}</span>)}</span>
        <span className="front-say"><span className="front-name"><b>{i.of(x)}</b>{x.rating.count > 0 && <span className="front-stars num"><Star size={16} aria-hidden="true" /><span className="sr">{t('star', { n: x.rating.average })}</span><span aria-hidden="true">{x.rating.average}</span> <small>({x.rating.count})</small></span>}</span>
        <span className="muted">{[i.text(x, 'area'), km !== null && t('kmAway', { n: km < 10 ? km.toFixed(1) : Math.round(km) }), x.from > 0 && t('fromPrice', { n: money(x.from) })].filter(Boolean).join(t('comma'))}</span>
        <span className="front-tags"><span className={x.open ? 'status status-open' : 'status status-cancelled'}>{t(x.open ? 'openNow' : 'closed')}</span>{x.queue.open && <span className="status status-done num">{t('nWaiting', { n: x.queue.waiting })}</span>}{x.weddingFrom > 0 && <span className="status status-groom num">{t('weddingFrom', { n: money(x.weddingFrom) })}</span>}</span></span>
        <span className="front-next">{x.next ? <><span>{t('nextFree')}</span> <b className="num">{day(x.next.date, x.today)} <bdi>{hhmm(x.next.start)}</bdi></b></> : t('noFree')}</span>
      </Link>
      <button type="button" className="icon-btn front-fav" aria-pressed={fav} aria-label={t('favouriteOf', { n: i.of(x) })} onClick={onFav}><Heart size={20} /></button>
    </li>
  )
}
export const DateField = ({ label, value, onChange, min, hint }: { label: string; value: string; onChange: (v: string) => void; min?: string; hint?: string }) => <Field label={label} type="date" value={value} min={min} hint={hint} onChange={e => onChange(e.target.value)} />
