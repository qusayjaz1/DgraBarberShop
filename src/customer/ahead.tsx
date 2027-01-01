import { Copy, Send } from 'lucide-react'
import type { CustomerBooking } from '../../shared/types.ts'
import { LATE } from '../../shared/late.ts'
import { movedTo, quietOff, sum } from '../../shared/quiet.ts'
import { BellRow, useBell } from '../bell.tsx'
import { api } from '../lib/api.ts'
import { useShop } from '../lib/data.tsx'
import { useI18n } from '../lib/i18n.tsx'
import { friendUrl } from '../lib/links.ts'
import { Button, Toggle, useRun, useToast } from '../ui.tsx'

interface Props { data: CustomerBooking; onChange: (r: CustomerBooking) => void }
const useMine = ({ data: { booking: b }, onChange }: Props) => async (path: string, body = {}) => onChange(await api<CustomerBooking>('POST', 'my/' + path, { code: b.code, phone: b.phone, ...body }))

/** What the shop asks for ahead. The money goes to the shop directly, so only the shop can say it arrived. */
export function Deposit(props: Props) {
  const i = useI18n(), { t } = i, { config: { settings: s } } = useShop(), run = useRun(), mine = useMine(props), d = props.data.deposit
  if (!d) return null
  const n = i.money(d.amount, s.currency), how = i.text(s, 'depositHow')
  if (d.state === 'paid') return <p className="ahead done" role="status">{t('dueIn', { n })}</p>
  return (
    <section className={`panel stack${d.state === 'due' ? ' ahead' : ''}`} aria-label={t('deposit')} aria-live="polite">
      <h2>{t(d.state === 'said' ? 'dueSaid' : 'dueTitle', { n })}</h2>
      {d.state === 'said' ? <p>{t('dueSaidText')}</p> : <>{how && <p className="ahead-how"><bdi>{how}</bdi></p>}
        <div className="row">{s.depositLink && <a className="btn btn-main" href={s.depositLink} target="_blank" rel="noreferrer">{t('dueOpen')}</a>}<Button kind={s.depositLink ? 'line' : 'main'} busy={run.busy} onClick={() => run(() => mine('paid'))}>{t('dueDone')}</Button></div><p className="muted">{t('dueRest')}</p></>}
    </section>
  )
}

/** On the day: what the chair says about its own time, and one tap for a client who will not make it in time. */
export function Late(props: Props) {
  const i = useI18n(), { t } = i, toast = useToast(), run = useRun(), mine = useMine(props), { booking: b, late, behind } = props.data
  const say = (minutes: number) => void run(async () => { await mine('late', { minutes }); if (minutes) toast(t('lateTold')) })
  return <>
    {behind > 0 && <p className="ahead" role="status">{t('behindMine', { n: behind, t: i.time(b.start + behind) })}</p>}
    {late !== null && <section className="panel stack" aria-label={t('lateTitle')}><div><h2>{t('lateTitle')}</h2><p className="muted" role="status">{late ? t('lateSaid', { n: late }) : t('lateText')}</p></div>
      <div className="late-steps" role="group" aria-label={t('lateTitle')}>{LATE.map(n => <button key={n} type="button" className="chip num" aria-pressed={late === n} disabled={run.busy} onClick={() => say(n)}>{t('minShort', { n })}</button>)}{late > 0 && <Button small kind="line" busy={run.busy} onClick={() => say(0)}>{t('lateNot')}</Button>}</div></section>}
  </>
}

/** A chair that came free before theirs. It is there until somebody takes it. */
export function Earlier(props: Props & { onTaken: () => void }) {
  const i = useI18n(), { t } = i, run = useRun(), mine = useMine(props), e = props.data.earlier, { config: { settings: s } } = useShop(), { booking: b, deposit: d } = props.data
  if (!e) return null
  const price = sum(movedTo(b.items, quietOff(s, e.date, e.start), d?.state === 'paid' ? d.amount : 0)), money = (n: number) => i.money(n, s.currency)
  return (
    <section className="panel stack ahead" aria-label={t('soonerTitle')}><h2>{t('soonerTitle')}</h2>
      <p className="lead num">{i.day(e.date, e.start, { weekday: 'long', day: 'numeric', month: 'long' })}{t('comma')}<bdi>{i.time(e.start)}</bdi></p>{price !== b.price && <p>{t('newPrice', { n: money(price), m: money(b.price) })}</p>}
      <div className="row"><Button busy={run.busy} onClick={() => run(async () => { await mine('move', { ...e, barberId: b.barberId, price }); props.onTaken() })}>{t('soonerTake')}</Button></div></section>
  )
}

/** Notifications about this booking, and with them on, whether to hear of an earlier chair. */
export function BookingBell(props: Props) {
  const { t } = useI18n(), toast = useToast(), run = useRun(), mine = useMine(props), { booking: b, sooner } = props.data, bell = useBell('customer', { tickets: [{ code: b.code, phone: b.phone }] })
  return <><BellRow bell={bell} why="bellBooking" code={b.code} />
    {bell.state === 'on' && sooner !== null && <Toggle label={t('soonerAsk')} on={sooner} onChange={on => void run(async () => { await mine('sooner', { on }); if (on) toast(t('soonerOn')) })} />}</>
}

/** What friends of theirs brought, and their own link to send. */
export function Friend(props: Props) {
  const i = useI18n(), { t } = i, { config: { settings: s } } = useShop(), run = useRun(), toast = useToast(), f = props.data.friend, b = props.data.booking, money = (n: number) => i.money(n, s.currency)
  if (!f) return null
  const link = async () => {
    if (f.code) return friendUrl(s.bookingUrl, f.code)
    const r = await api<CustomerBooking>('POST', 'my/friend', { code: b.code, phone: b.phone }); props.onChange(r)
    return friendUrl(s.bookingUrl, r.friend!.code)
  }
  const copy = async (url: string) => { await navigator.clipboard.writeText(url); toast(t('copied')) }
  const send = async () => { const url = await link(); try { await navigator.share({ title: i.text(s, 'shopName'), text: t('friendSay', { n: i.text(s, 'shopName') }), url }) } catch (e) { if ((e as Error).name !== 'AbortError') await copy(url) } }
  return (
    <section className="panel stack" aria-label={t('friendTitle')}>
      {f.waiting.length > 0 && <div className="ahead"><b>{t('friendWaiting', { n: money(f.waiting[0]) })}</b><p>{t(f.waiting.length > 1 ? 'friendWaitingMore' : 'friendWaitingText')}</p></div>}
      {f.off > 0 && <><div><h2>{t('friendTitle')}</h2><p className="muted">{t('friendText', { n: money(f.off) })}</p></div>
        <div className="row">{'share' in navigator && <Button busy={run.busy} onClick={() => void run(send)}><Send size={18} className="flip" />{t('friendSend')}</Button>}<Button kind={'share' in navigator ? 'line' : 'main'} busy={run.busy} onClick={() => void run(async () => copy(await link()))}><Copy size={18} />{t('copyLink')}</Button></div></>}
    </section>
  )
}
