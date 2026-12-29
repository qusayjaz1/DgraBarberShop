import { motion } from 'motion/react'
import { Store } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, type ReactNode } from 'react'
import { Book } from './customer/book.tsx'
import { Home } from './customer/home.tsx'
import { My } from './customer/my.tsx'
import { Queue } from './customer/queue.tsx'
import { Weddings } from './customer/weddings.tsx'
import { With } from './customer/with.tsx'
import { ShopProvider, useShop } from './lib/data.tsx'
import { useI18n, type Word } from './lib/i18n.tsx'
import { go, isOpenPage, shopKey, usePage, useRoute, type Page } from './lib/router.ts'
import { Mark, Wordmark } from './logo.tsx'
import { Grooms } from './platform/grooms.tsx'
import { Join } from './platform/join.tsx'
import { Shops } from './platform/shops.tsx'
import { Visits } from './platform/visits.tsx'
import { Opening, Scene, SkyButton } from './scene.tsx'
import { Button, ease, LangPicker, Link } from './ui.tsx'

const Staff = lazy(() => import('./staff/staff.tsx'))
const Admin = lazy(() => import('./platform/admin.tsx'))
const DemoBar = __DEMO__ ? lazy(() => import('./demo/bar.tsx')) : null
const Wait = () => <div className="splash"><Mark size={72} /></div>

export function App() {
  const { shop, page } = useRoute(), { t } = useI18n()
  return (
    <><Scene /><Opening />{DemoBar && <Suspense><DemoBar /></Suspense>}
      {isOpenPage(page) ? <Open /> : <ShopProvider key={shopKey(shop)} fallback={(error, retry) => !error ? <Wait /> : <div className="splash"><Mark size={72} />{error.message === 'noShop' ? <><p>{t('e_noShop')}</p><Button onClick={() => go('shops')}>{t('allShops')}</Button></> : <><p>{t('e_network')}</p><Button onClick={retry}>{t('tryAgain')}</Button></>}</div>}>
        {page.startsWith('staff') ? <Suspense fallback={<Wait />}><Staff /></Suspense> : <Customer />}
      </ShopProvider>}</>
  )
}

/** Moves but never fades: glass inside something see-through has nothing to blur. */
function Main({ k, children }: { k: string; children: ReactNode }) {
  const first = useRef(true)
  useEffect(() => { first.current = false }, [])
  return <motion.main key={k} initial={first.current ? false : { y: 14 }} animate={{ y: 0 }} transition={{ duration: .28, ease }}>{children}</motion.main>
}

const titles: Partial<Record<Page, Word>> = { my: 'myBooking', queue: 'queue', book: 'book', weddings: 'weddings' }
function Customer() {
  const { shop: at, page, id } = useRoute(), i = useI18n(), { t } = i, { config: c } = useShop(), shop = i.text(c.settings, 'shopName'), many = c.shops > 1, lost = page === 'home' && !at && many
  const barber = c.barbers.find(b => b.id === id), title = page === 'with' && barber ? i.of(barber) : titles[page] ? t(titles[page]) : ''
  useEffect(() => { document.title = title ? `${title} | ${shop}` : shop }, [title, shop])
  useEffect(() => { if (lost) go('shops', {}, {}, true) }, [lost])
  if (lost) return <Wait />
  return (
    <div className={`site on-${page}`}>
      <header className="top">
        <Link to="home" className="logo"><Wordmark name={shop} /></Link>
        <nav>
          {many && <Link to="shops" className="to-shops" aria-label={t('allShops')}><Store size={19} aria-hidden="true" /><span>{t('allShops')}</span></Link>}
          <Link to="my" aria-current={page === 'my' ? 'page' : undefined}>{t('myBooking')}</Link>
          <LangPicker />
          {page !== 'book' && c.live && <Link to="book" className="btn btn-main btn-small">{t('book')}</Link>}
        </nav>
      </header>
      <Main k={page + id}>
        {!c.live && page !== 'my' && <p className="closed-note" role="status">{t('notLiveNote')}</p>}
        {page === 'book' && c.live ? <Book /> : page === 'my' ? <My /> : page === 'queue' ? <Queue /> : page === 'weddings' && c.packages.length > 0 ? <Weddings /> : page === 'with' && barber ? <With key={id} b={barber} /> : <Home />}
      </Main>
      <footer className="foot"><span className="foot-name"><Mark size={30} />{shop}</span><span className="row"><SkyButton /><Link to="staff">{t('staff')}</Link></span></footer>
    </div>
  )
}

const openTitles: Partial<Record<Page, Word>> = { shops: 'allShops', grooms: 'weddings', visits: 'myBookings', join: 'joinTitle', admin: 'admin' }
function Open() {
  const page = usePage(), { t } = useI18n(), link = (to: Page, word: Word) => <Link to={to} aria-current={page === to ? 'page' : undefined}>{t(word)}</Link>
  useEffect(() => { document.title = `${t(openTitles[page]!)} | Fadeline` }, [page, t])
  if (page === 'admin') return <Suspense fallback={<Wait />}><Admin /></Suspense>
  return (
    <div className={`site on-${page}`}>
      <header className="top"><Link to="shops" className="logo"><Wordmark name="Fadeline" /></Link><nav>{link('grooms', 'weddings')}{link('visits', 'myBookings')}<LangPicker /></nav></header>
      <Main k={page}>{page === 'grooms' ? <Grooms /> : page === 'visits' ? <Visits /> : page === 'join' ? <Join /> : <Shops />}</Main>
      <footer className="foot"><span className="foot-name"><Mark size={30} />Fadeline</span><span className="row"><SkyButton /><Link to="join">{t('joinLink')}</Link><Link to="admin">{t('admin')}</Link></span></footer>
    </div>
  )
}
