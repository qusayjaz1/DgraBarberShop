import type { CustomerBooking } from '../../shared/types.ts'
import { BellRow, useBell } from '../bell.tsx'
import { api } from '../lib/api.ts'
import { useShop } from '../lib/data.tsx'
import { useI18n } from '../lib/i18n.tsx'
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

/** A chair that came free before theirs. It is there until somebody takes it. */
export function Earlier(props: Props & { onTaken: () => void }) {
  const i = useI18n(), { t } = i, run = useRun(), mine = useMine(props), e = props.data.earlier
  if (!e) return null
  return (
    <section className="panel stack ahead" aria-label={t('soonerTitle')}><h2>{t('soonerTitle')}</h2>
      <p className="lead num">{i.date(e.date, { weekday: 'long', day: 'numeric', month: 'long' })}{t('comma')}<bdi>{i.time(e.start)}</bdi></p>
      <div className="row"><Button busy={run.busy} onClick={() => run(async () => { await mine('move', { ...e, barberId: props.data.booking.barberId }); props.onTaken() })}>{t('soonerTake')}</Button></div></section>
  )
}

/** Notifications about this booking, and with them on, whether to hear of an earlier chair. */
export function BookingBell(props: Props) {
  const { t } = useI18n(), toast = useToast(), run = useRun(), mine = useMine(props), { booking: b, sooner } = props.data, bell = useBell('customer', { tickets: [{ code: b.code, phone: b.phone }] })
  return <><BellRow bell={bell} why="bellBooking" code={b.code} />
    {bell.state === 'on' && sooner !== null && <Toggle label={t('soonerAsk')} on={sooner} onChange={on => void run(async () => { await mine('sooner', { on }); if (on) toast(t('soonerOn')) })} />}</>
}
