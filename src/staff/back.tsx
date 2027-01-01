import { ChevronDown, FileUp } from 'lucide-react'
import { useState } from 'react'
import { KINDS, missing, pieces, type Copy, type Kind, type Restored, type SavedCopy } from '../../shared/restore.ts'
import { realDay } from '../../shared/time.ts'
import { api } from '../lib/api.ts'
import { useI18n } from '../lib/i18n.tsx'
import { readBack } from '../lib/sheet.ts'
import type { Word } from '../lib/words.ts'
import { Button, Sheet, Toggle, useRun } from '../ui.tsx'
import { useStaff } from './state.tsx'

const TITLES: Record<Kind, Word> = { customers: 'clients', bookings: 'cBookings', services: 'tabServices', barbers: 'tabTeam', products: 'tabProducts', styles: 'tabCuts', packages: 'tabPackages', giftCards: 'giftCards', sales: 'cSales', expenses: 'expenses', closings: 'tillDays' }
/** People look for a client first, so the list is not in the order it is sent. */
const SHOWN = Object.keys(TITLES) as Kind[]
type Found = { file: SavedCopy; now: Copy; gone: Record<Kind, any[]> }

/** Opens a file this app made, shows what the shop no longer has, and puts back what the owner ticks. Nothing is ticked at first: some of it was deleted on purpose. */
export function BringBack({ readAll }: { readAll: () => Promise<Copy> }) {
  const i = useI18n(), { t } = i, { s } = useStaff(), run = useRun(), [found, setFound] = useState<Found | null>(null), code = s.settings.countryCode
  const open = (f: File) => void run(async () => { const file = await readBack(new Uint8Array(await f.arrayBuffer())), now = await readAll(); setFound({ file, now, gone: missing(file.data, now, code) }) })
  return <><h3 className="later">{t('backTitle')}</h3><p>{t('backText')}</p>
    <div><label className={`btn btn-line filepick ${run.busy ? 'busy' : ''}`}>{run.busy ? <span className="spin" /> : <FileUp size={18} />}{t('backPick')}<input type="file" accept=".xlsx" disabled={run.busy} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) open(f) }} /></label></div>
    {found && <Pick found={found} onClose={() => setFound(null)} />}</>
}

function Pick({ found: { file, now, gone }, onClose }: { found: Found; onClose: () => void }) {
  const i = useI18n(), { t } = i, { s, refresh } = useStaff(), run = useRun(), [on, setOn] = useState<ReadonlySet<any>>(new Set()), [open, setOpen] = useState<Kind | ''>(''), [done, setDone] = useState<Restored | null>(null)
  const kinds = SHOWN.filter(k => gone[k].length), all = kinds.flatMap(k => gone[k]), names = [s.settings.shopName, s.settings.shopNameAr, s.settings.shopNameHe]
  const put = (list: any[], yes: boolean) => setOn(was => { const next = new Set(was); for (const x of list) if (yes) next.add(x); else next.delete(x); return next })
  const day = (d: string) => i.date(d, { day: 'numeric', month: 'short', year: 'numeric' }), money = (n: number) => i.money(n, s.settings.currency)
  const line = (k: Kind, x: any): [React.ReactNode, React.ReactNode] => k === 'customers' ? [<bdi>{x.name}</bdi>, <bdi dir="ltr">{x.phone}</bdi>]
    : k === 'bookings' ? [<bdi>{x.name}</bdi>, <>{day(realDay(x.date, x.start).date)} {i.time(x.start)}</>]
    : k === 'sales' ? [<>{x.items.map((p: any) => i.of(p)).join(t('comma'))}</>, <>{day(x.date)} {money(x.amount)}</>]
    : k === 'giftCards' ? [<bdi>{x.name || t('giftCard')}</bdi>, <>{day(x.date)} {money(x.amount)}</>]
    : k === 'expenses' ? [<bdi>{x.label}</bdi>, <>{day(x.date)} {money(x.amount)}</>]
    : k === 'closings' ? [day(x.date), money(x.counted)]
    : k === 'services' || k === 'products' || k === 'packages' ? [<bdi>{i.of(x)}</bdi>, money(x.price)] : [<bdi>{i.of(x)}</bdi>, '']
  const go = () => run(async () => {
    const sum: Restored = { added: 0, taken: 0, other: 0 }, picked = Object.fromEntries(KINDS.map(k => [k, gone[k].filter(x => on.has(x))])) as Record<Kind, any[]>
    // Each piece stands on its own. If the connection drops, the same file brings the rest.
    try { for (const p of pieces(file.data, now, s.settings.countryCode, picked)) { const r = await api<Restored>('POST', 'owner/restore', p); sum.added += r.added; sum.taken += r.taken; sum.other += r.other } } finally { await refresh() }
    setDone(sum)
  })
  const some = (k: Kind) => gone[k].some(x => on.has(x))
  if (done) return <Sheet title={t('backTitle')} onClose={onClose}><div className="stack" role="status"><p><b>{t('backDone', { n: done.added })}</b></p>{done.taken > 0 && <p className="notice">{t('backTaken', { n: done.taken })}</p>}{done.other > 0 && <p className="notice">{t('backLeft', { n: done.other })}</p>}{some('barbers') && <p>{t('backPins')}</p>}{gone.bookings.some(b => on.has(b) && b.status === 'booked' && b.date >= s.today) && <p>{t('backCodes')}</p>}</div><div className="row end"><Button onClick={onClose}>{t('close')}</Button></div></Sheet>
  return <Sheet title={t('backTitle')} onClose={() => { if (!run.busy) onClose() }}>
    <p className="muted">{t('backFrom', { d: i.date(file.made, { day: 'numeric', month: 'long', year: 'numeric' }) })}</p>
    {!names.includes(file.shop) && <p className="notice">{t('backOther', { x: file.shop })}</p>}
    {all.length === 0 ? <><p>{t('backNothing')}</p><div className="row end"><Button onClick={onClose}>{t('close')}</Button></div></> : <>
      <p>{t('backTick')}</p><div><button type="button" className="text-btn" onClick={() => put(all, on.size < all.length)}>{t(on.size < all.length ? 'backAll' : 'backNone')}</button></div>
      <ul className="back-list">{kinds.map(k => { const n = gone[k].filter(x => on.has(x)).length, wide = open === k; return <li key={k}>
        <div className="row between nowrap"><Toggle label={t(TITLES[k])} on={n === gone[k].length} onChange={yes => put(gone[k], yes)} /><button type="button" className="back-open" aria-expanded={wide} aria-label={`${t('backShow')}: ${t(TITLES[k])}`} onClick={() => setOpen(wide ? '' : k)}><span className="num">{n ? t('backOf', { n, m: gone[k].length }) : gone[k].length}</span><ChevronDown size={18} aria-hidden="true" /></button></div>
        {wide && <ul tabIndex={0} aria-label={t(TITLES[k])}>{gone[k].map((x, n) => { const [a, b] = line(k, x); return <li key={n}><label><input type="checkbox" checked={on.has(x)} onChange={e => put([x], e.target.checked)} /><span className="grow">{a}</span><small className="muted num">{b}</small></label></li> })}</ul>}</li> })}</ul>
      <div className="row end"><Button busy={run.busy} disabled={!on.size} onClick={() => void go()}>{t('backDo', { n: on.size })}</Button></div></>}
  </Sheet>
}
