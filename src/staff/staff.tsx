import './staff.css'
import { Banknote, CalendarDays, Clock3, Ellipsis, Gem, LogOut, MessageSquare, Scissors, ShoppingBag, Store, Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { daysBetween } from '../../shared/time.ts'
import { api, setToken } from '../lib/api.ts'
import { useShop } from '../lib/data.tsx'
import { useSwipe } from '../lib/drag.ts'
import { useI18n, type Word } from '../lib/i18n.tsx'
import { go, usePage, type Page } from '../lib/router.ts'
import { Mark, Wordmark } from '../logo.tsx'
import { Button, Face, Field, LangPicker, Link, Sheet, TabBar, useRun } from '../ui.tsx'
import { DEMO_PIN } from '../demo/pin.ts'
import { BookingSheet } from './booking-sheet.tsx'
import { Calendar } from './calendar.tsx'
import { Clients } from './clients.tsx'
import { Counter } from './counter.tsx'
import { Me } from './me.tsx'
import { Messages } from './messages.tsx'
import { Money } from './money.tsx'
import { Screen as Tv } from './screen.tsx'
import { signedIn, signOut, useSession } from './session.ts'
import { Shop, useStanding } from './shop.tsx'
import { StaffProvider, useStaff } from './state.tsx'
import { Today } from './today.tsx'
import { StaffWeddings } from './weddings.tsx'

export default function Staff() {
  const { signed, version } = useSession(), { t } = useI18n(), { config: c } = useShop()
  useEffect(() => { document.title = `${t('staff')} | ${c.settings.shopName}` }, [t, c.settings.shopName])
  if (c.needsSetup) return <Setup />
  if (!signed) return <SignIn />
  return <StaffProvider key={version} fallback={<div className="splash"><Mark size={72} /></div>}><Frame /></StaffProvider>
}

const nav: { page: Page; word: Word; icon: typeof Users; owner?: boolean; barber?: boolean }[] = [
  { page: 'staff', word: 'today', icon: Scissors }, { page: 'staff-calendar', word: 'calendar', icon: CalendarDays }, { page: 'staff-clients', word: 'clients', icon: Users }, { page: 'staff-me', word: 'myHours', icon: Clock3, barber: true }, { page: 'staff-weddings', word: 'weddings', icon: Gem }, { page: 'staff-counter', word: 'counter', icon: ShoppingBag }, { page: 'staff-money', word: 'money', icon: Banknote },
  { page: 'staff-messages', word: 'messages', icon: MessageSquare, owner: true }, { page: 'staff-shop', word: 'shop', icon: Store, owner: true },
]
const screens: Partial<Record<Page, () => React.ReactNode>> = { staff: Today, 'staff-calendar': Calendar, 'staff-clients': Clients, 'staff-money': Money, 'staff-counter': Counter, 'staff-messages': Messages, 'staff-shop': Shop, 'staff-me': Me, 'staff-weddings': StaffWeddings }

function Frame() {
  const i = useI18n(), { t } = i, page = usePage(), { s, owner, opened } = useStaff(), [more, setMore] = useState(false)
  const items = nav.filter(n => owner ? !n.barber : !n.owner).filter(n => n.page !== 'staff-weddings' || s.weddings.length > 0 || (owner ? s.packages.length > 0 : s.barbers.find(b => b.id === s.session.barberId)?.weddings)), current = items.some(n => n.page === page) ? page : 'staff', Screen = screens[current]!
  const me = s.barbers.find(b => b.id === s.session.barberId), badges: Partial<Record<Page, number>> = { 'staff-shop': s.reviews.filter(r => r.status === 'pending').length, 'staff-weddings': s.weddings.filter(w => w.status === 'new' && w.date >= s.today).length }
  const item = (n: typeof nav[number], onGo?: () => void) => <Link key={n.page} to={n.page} onGo={onGo} aria-current={n.page === current ? 'page' : undefined}><n.icon size={20} /><span>{t(n.word)}</span>{!!badges[n.page] && <em className="num">{badges[n.page]}</em>}</Link>
  const out = <button type="button" onClick={signOut}><LogOut size={18} className="flip" />{t('signOut')}</button>
  const said = useStanding(), ending = !!s.plan?.until && (s.plan.standing === 'due' || daysBetween(s.today, s.plan.until) <= 7)
  const at = items.findIndex(n => n.page === current), from = useRef(0)
  const swipe = useSwipe(i.rtl, way => { const to = items[at + way]; if (to) { from.current = way; go(to.page) } })
  useEffect(() => { from.current = 0 }, [current])
  if (page === 'staff-screen' && owner) return <Tv />
  return (
    <div className="desk-frame">
      <aside className="side"><Link to="home" className="logo"><Wordmark name={i.text(s.settings, 'shopName')} size={24} /></Link><nav>{items.map(n => item(n))}</nav>
        <div className="side-end"><span className="side-me"><Face name={owner ? t('owner') : i.of(me)} photo={me?.photo} size={32} />{owner ? t('owner') : i.of(me)}</span><LangPicker />{out}</div></aside>
      <main className="desk-main" key={current} style={{ '--from': `${from.current * (i.rtl ? -72 : 72)}px` } as React.CSSProperties} onPointerDown={swipe}>{!s.live && <p className="notice">{t('waitingNote')}</p>}{ending && <div className="notice row between"><span>{said}</span><Button small kind="line" onClick={() => go('staff-shop', { code: 'tabPlan' })}>{t('yourPlan')}</Button></div>}<Screen /></main>
      <TabBar label={t('staff')} tabs={[...items.slice(0, 4).map(n => ({ key: n.page, label: t(n.word), icon: n.icon, on: n.page === current, to: n.page, badge: badges[n.page] })), { key: 'more', label: t('more'), icon: Ellipsis, on: at > 3, onTap: () => setMore(true) }]} />
      {more && <Sheet title={t('more')} onClose={() => setMore(false)}><div className="more-list">{items.slice(4).map(n => item(n, () => setMore(false)))}<LangPicker />{out}</div></Sheet>}
      {opened && <BookingSheet key={opened} />}
    </div>
  )
}

function SignIn() {
  const i = useI18n(), { t } = i, { config: c } = useShop(), run = useRun(), [who, setWho] = useState(''), [pin, setPin] = useState('')
  const people = [{ id: 'owner', label: t('owner'), photo: '' }, ...c.barbers.map(b => ({ id: b.id, label: i.of(b), photo: b.photo }))]
  return (
    <div className="gate"><form className="stack" onSubmit={e => { e.preventDefault(); void run(async () => { try { const r = await api('POST', 'auth/login', { who, pin }); setToken(r.token); signedIn() } finally { setPin('') } }) }}>
      <button type="button" className="logo gate-logo" onClick={() => go('home')}><Wordmark name={i.text(c.settings, 'shopName')} size={34} /></button>
      <h1>{t('whoAreYou')}</h1>
      <div className="who" role="group" aria-label={t('whoAreYou')}>{people.map(p => <button key={p.id} type="button" aria-pressed={who === p.id} onClick={() => { setWho(p.id); setPin('') }}><Face name={p.label} photo={p.photo} size={52} />{p.label}</button>)}</div>
      {who && <><Field key={who} label={t('pin')} type="password" inputMode="numeric" autoComplete="current-password" autoFocus dir="ltr" value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} maxLength={12} hint={__DEMO__ || import.meta.env.DEV ? t('demoPin', { p: DEMO_PIN }) : undefined} /><Button type="submit" busy={run.busy} disabled={pin.length < 6}>{t('signIn')}</Button></>}
    </form></div>
  )
}

function Setup() {
  const { t } = useI18n(), { refresh } = useShop(), run = useRun(), [pin, setPin] = useState(''), [code, setCode] = useState('')
  return (
    <div className="gate"><form className="stack" onSubmit={e => { e.preventDefault(); void run(async () => { const r = await api('POST', 'auth/setup', { pin, setupCode: code }); setToken(r.token); signedIn(); await refresh() }) }}>
      <Mark size={56} /><h1>{t('setupTitle')}</h1><p>{t('setupText')}</p>
      <LangPicker />
      <Field label={t('pin')} type="password" inputMode="numeric" autoComplete="new-password" dir="ltr" value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} maxLength={12} />
      <Field label={t('setupCode')} autoComplete="off" value={code} onChange={e => setCode(e.target.value)} />
      <Button type="submit" busy={run.busy} disabled={pin.length < 6}>{t('createPin')}</Button>
    </form></div>
  )
}
