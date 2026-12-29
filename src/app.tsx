import { AnimatePresence, motion } from 'motion/react'
import { lazy, Suspense, useEffect } from 'react'
import { Book } from './customer/book.tsx'
import { Home } from './customer/home.tsx'
import { My } from './customer/my.tsx'
import { Queue } from './customer/queue.tsx'
import { ShopProvider, useShop } from './lib/data.tsx'
import { useI18n } from './lib/i18n.tsx'
import { usePage } from './lib/router.ts'
import { Button, ease, Link, Mark } from './ui.tsx'

const Staff = lazy(() => import('./staff/staff.tsx'))
const DemoBar = __DEMO__ ? lazy(() => import('./demo/bar.tsx')) : null

export function App() {
  const page = usePage(), { t } = useI18n()
  return (
    <ShopProvider fallback={(error, retry) => <div className="splash"><Mark size={72} />{error && <><p>{t('e_network')}</p><Button onClick={retry}>{t('find')}</Button></>}</div>}>
      {DemoBar && <Suspense><DemoBar /></Suspense>}
      {page.startsWith('staff') ? <Suspense fallback={<div className="splash"><Mark size={72} /></div>}><Staff /></Suspense> : <Customer />}
    </ShopProvider>
  )
}

function Customer() {
  const page = usePage(), i = useI18n(), { t } = i, { config: c } = useShop(), shop = i.pick(c.settings.shopName, c.settings.shopNameAr)
  useEffect(() => { document.title = page === 'home' ? shop : `${t(page === 'my' ? 'myBooking' : page === 'queue' ? 'queue' : 'book')} | ${shop}` }, [page, shop, t])
  return (
    <div className={`site on-${page}`}>
      <header className="top">
        <Link to="home" className="logo"><Mark /><span>{shop}</span></Link>
        <nav>
          <Link to="my" aria-current={page === 'my' ? 'page' : undefined}>{t('myBooking')}</Link>
          <button type="button" className="text-btn" lang={i.lang === 'en' ? 'ar' : 'en'} onClick={() => i.setLang(i.lang === 'en' ? 'ar' : 'en')}>{t('otherLang')}</button>
          {page !== 'book' && <Link to="book" className="btn btn-main btn-small">{t('book')}</Link>}
        </nav>
      </header>
      <AnimatePresence mode="wait" initial={false}>
        <motion.main key={page} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .16, ease }}>
          {page === 'book' ? <Book /> : page === 'my' ? <My /> : page === 'queue' ? <Queue /> : <Home />}
        </motion.main>
      </AnimatePresence>
      <footer className="foot"><span>{shop}</span><Link to="staff">{t('staff')}</Link></footer>
    </div>
  )
}
