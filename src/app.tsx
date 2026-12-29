import { motion } from 'motion/react'
import { lazy, Suspense, useEffect, useRef } from 'react'
import { Book } from './customer/book.tsx'
import { Home } from './customer/home.tsx'
import { My } from './customer/my.tsx'
import { Queue } from './customer/queue.tsx'
import { ShopProvider, useShop } from './lib/data.tsx'
import { useI18n } from './lib/i18n.tsx'
import { usePage } from './lib/router.ts'
import { Mark, Wordmark } from './logo.tsx'
import { Scene } from './scene.tsx'
import { Button, ease, LangPicker, Link } from './ui.tsx'

const Staff = lazy(() => import('./staff/staff.tsx'))
const DemoBar = __DEMO__ ? lazy(() => import('./demo/bar.tsx')) : null

export function App() {
  const page = usePage(), { t } = useI18n()
  return (
    <><Scene /><ShopProvider fallback={(error, retry) => <div className="splash"><Mark size={72} />{error && <><p>{t('e_network')}</p><Button onClick={retry}>{t('find')}</Button></>}</div>}>
      {DemoBar && <Suspense><DemoBar /></Suspense>}
      {page.startsWith('staff') ? <Suspense fallback={<div className="splash"><Mark size={72} /></div>}><Staff /></Suspense> : <Customer />}
    </ShopProvider></>
  )
}

function Customer() {
  const page = usePage(), i = useI18n(), { t } = i, { config: c } = useShop(), shop = i.text(c.settings, 'shopName'), first = useRef(true)
  useEffect(() => { first.current = false }, [])
  useEffect(() => { document.title = page === 'home' ? shop : `${t(page === 'my' ? 'myBooking' : page === 'queue' ? 'queue' : 'book')} | ${shop}` }, [page, shop, t])
  return (
    <div className={`site on-${page}`}>
      <header className="top">
        <Link to="home" className="logo"><Wordmark name={shop} /></Link>
        <nav>
          <Link to="my" aria-current={page === 'my' ? 'page' : undefined}>{t('myBooking')}</Link>
          <LangPicker />
          {page !== 'book' && <Link to="book" className="btn btn-main btn-small">{t('book')}</Link>}
        </nav>
      </header>
      {/* Moves but never fades: glass inside something see-through has nothing to blur. */}
        <motion.main key={page} initial={first.current ? false : { y: 14 }} animate={{ y: 0 }} transition={{ duration: .28, ease }}>
          {page === 'book' ? <Book /> : page === 'my' ? <My /> : page === 'queue' ? <Queue /> : <Home />}
        </motion.main>
      <footer className="foot"><span className="foot-name"><Mark size={30} />{shop}</span><Link to="staff">{t('staff')}</Link></footer>
    </div>
  )
}
