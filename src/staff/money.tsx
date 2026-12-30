import { motion } from 'motion/react'
import { Copy, Download, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { Report } from '../../shared/types.ts'
import { addDays } from '../../shared/time.ts'
import { api } from '../lib/api.ts'
import { usePoll } from '../lib/data.tsx'
import { useI18n } from '../lib/i18n.tsx'
import { Toggle, Button, ease, Face, Field, Rolling, Segments, Sheet, useRun, useToast } from '../ui.tsx'
import { Closings, TillSheet } from './till.tsx'
import { useAct, useStaff } from './state.tsx'

const spans = { 7: 'days7', 30: 'days30', 90: 'days90' } as const
export function Money() {
  const i = useI18n(), { t } = i, { s, owner } = useStaff(), [span, setSpan] = useState<'7' | '30' | '90'>('30'), run = useRun(), toast = useToast(), [till, setTill] = useState('')
  const from = addDays(s.today, 1 - Number(span)), { data: r, refresh } = usePoll(() => api<Report>('GET', `staff/report?from=${from}&to=${s.today}`), 60_000, [from, s.today])
  const money = (n: number) => i.money(n, s.settings.currency), change = r && r.previousRevenue ? Math.round((r.revenue / r.previousRevenue - 1) * 100) : null
  const quiet = r && !r.visits && !r.products && !r.expenses && !r.giftSold
  const csv = () => [['date', 'visits', 'revenue'], ...r!.byDay.map(d => [d.date, d.visits, d.revenue])].map(x => x.join(',')).join('\n')
  const save = () => {
    if (__DEMO__) { void run(async () => { await navigator.clipboard.writeText(csv()); toast(t('saved')) }); return }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv()], { type: 'text/csv' })); a.download = `${from}_${s.today}.csv`; a.click(); URL.revokeObjectURL(a.href)
  }
  return (
    <>
      <header className="desk-head"><h1>{t('money')}</h1><div className="row"><Segments label={t('date')} value={span} onChange={setSpan} options={(['7', '30', '90'] as const).map(value => ({ value, label: t(spans[value]) }))} /><Button kind="line" small disabled={!r?.visits} onClick={save}>{__DEMO__ ? <Copy size={16} /> : <Download size={16} />}{t(__DEMO__ ? 'copyCsv' : 'csv')}</Button></div></header>
      {!r ? <p className="empty">{t('loading')}</p> : <>
        {quiet ? <p className="empty">{t('noMoney')}</p> : <>
        <section className="money-lead"><h2>{t('revenue')}</h2><p className="money-big num">{money(r.revenue)}</p>{change !== null && <p className="muted">{t('vsPrev', { n: `\u2066${change > 0 ? '+' : ''}${change}%\u2069`, d: span })}</p>}
          {r.revenue > 0 && <Bars key={span} report={r} weekly={span === '90'} money={money} />}</section>
        <dl className="tally wide"><div><dt>{t('visits')}</dt><dd><Rolling value={r.visits} /></dd></div><div><dt>{t('average')}</dt><dd className="num">{money(r.average)}</dd></div><div><dt>{t('tips')}</dt><dd className="num">{money(r.tips)}</dd></div><div><dt>{t('noShows')}</dt><dd><Rolling value={r.noShows} /></dd></div></dl>
        <div className="money-cols">
          <section><h2>{t(owner ? 'byBarber' : 'share')}</h2><div className="scroll-x"><table className="table"><thead><tr><th>{t('barber')}</th><th>{t('visits')}</th><th>{t('revenue')}</th><th className="hide-s">{t('tips')}</th><th>{t('share')}</th></tr></thead><tbody>{r.byBarber.filter(b => b.visits || owner).map(b => { const who = s.barbers.find(x => x.id === b.barberId); return <tr key={b.barberId}><th scope="row"><span><Face name={i.of(who)} photo={who?.photo} size={28} />{i.of(who)}</span></th><td>{b.visits}</td><td>{money(b.revenue)}</td><td className="hide-s">{money(b.tips)}</td><td><b>{money(b.commission + b.tips)}</b></td></tr> })}</tbody></table></div><p className="muted small">{t('payNote')}</p></section>
          <section><h2>{t('popular')}</h2><ul className="ranks">{r.byService.map(x => <li key={x.id}><span>{i.of(x)}</span><span className="num">{money(x.revenue)}</span><i><motion.b initial={{ scaleX: 0 }} animate={{ scaleX: x.revenue / Math.max(1, r.byService[0].revenue) }} transition={{ duration: .5, ease }} /></i></li>)}</ul></section>
        </div>
        </>}
        {owner && <Closings from={from} onOpen={setTill} />}
        {owner && <Statement r={r} from={from} money={money} reload={refresh} />}
        {r.visits > 0 && <Heat heat={r.heat} />}
      </>}
      {till && <TillSheet day={till} onClose={() => setTill('')} />}
    </>
  )
}

/** How takings turn into what stays, top to bottom like a till receipt, with the expenses that go into it. */
function Statement({ r, from, money, reload }: { r: Report; from: string; money: (n: number) => string; reload: () => Promise<void> }) {
  const i = useI18n(), { t } = i, { s, act } = useStaff(), drop = useAct(), run = useRun(), [add, setAdd] = useState(false), [label, setLabel] = useState(''), [amount, setAmount] = useState(''), [date, setDate] = useState(s.today), [cash, setCash] = useState(false)
  const share = r.byBarber.reduce((n, b) => n + b.commission, 0), list = s.expenses.filter(e => e.date >= from && e.date <= s.today).sort((a, b) => b.date.localeCompare(a.date)), unspent = s.giftCards.reduce((n, g) => n + g.balance, 0)
  const less = (n: number) => `\u2066−\u2069${money(n)}`, line = (name: string, n: number, minus?: boolean) => <div><dt>{name}</dt><dd className="num">{minus && n ? less(n) : money(n)}</dd></div>
  const taken = Object.values(r.byMethod).reduce((n, x) => n + x, 0)
  return (
    <div className="money-cols">
      <section><h2>{t('kept')}</h2>
        <dl className="receipt">{line(t('revenue'), r.revenue)}{line(t('productsSold'), r.products)}{r.deposits > 0 && line(t('depositsKept'), r.deposits)}{line(t('productCost'), r.productCost, true)}{line(t('barberPay'), share, true)}{line(t('expenses'), r.expenses, true)}<div className="sum"><dt>{t('kept')}</dt><dd className="num">{r.kept < 0 ? less(-r.kept) : money(r.kept)}</dd></div></dl>
        <h2 className="later">{t('howPaid')}</h2>
        <ul className="ranks">{(['cash', 'card', 'transfer'] as const).map(m => <li key={m}><span>{t(m)}</span><span className="num">{money(r.byMethod[m])}</span><i><motion.b initial={{ scaleX: 0 }} animate={{ scaleX: r.byMethod[m] / Math.max(1, taken) }} transition={{ duration: .5, ease }} /></i></li>)}</ul><p className="muted small">{t('howPaidNote')}</p>
        <h2 className="later">{t('cardsAll')}</h2><dl className="receipt">{line(t('sold'), r.giftSold)}{line(t('onGift'), r.giftUsed)}{line(t('giftOpen'), unspent)}</dl></section>
      <section><div className="row between"><h2>{t('expenses')}</h2><Button small kind="line" onClick={() => setAdd(true)}><Plus size={16} />{t('addExpense')}</Button></div>
        {list.length ? <ul className="rows">{list.map(e => <li key={e.id} className="line still"><span className="grow"><b><bdi>{e.label}</bdi></b><small className="num">{i.date(e.date, { day: 'numeric', month: 'short' })}{e.cash && <>{t('comma')}{t('tillSpent')}</>}</small></span><span className="num">{money(e.amount)}</span><button type="button" className="icon-btn" disabled={drop.busy} aria-label={`${t('remove')}: ${e.label}`} onClick={() => drop('DELETE', 'owner/expenses/' + e.id).then(reload)}><Trash2 size={18} /></button></li>)}</ul> : <p className="empty">{t('noExpenses')}</p>}</section>
      {add && <Sheet title={t('addExpense')} onClose={() => setAdd(false)}><form className="stack" onSubmit={e => { e.preventDefault(); void run(async () => { await act('POST', 'owner/expenses', { date, amount: Number(amount), label, cash }, t('saved')); await reload(); setAdd(false); setLabel(''); setAmount(''); setCash(false) }) }}><Field label={t('expenseFor')} value={label} onChange={e => setLabel(e.target.value)} dir="auto" maxLength={60} required /><div className="grid2"><Field label={t('amount')} type="number" inputMode="numeric" min={1} value={amount} onChange={e => setAmount(e.target.value)} dir="ltr" required /><Field label={t('date')} type="date" max={s.today} value={date} onChange={e => setDate(e.target.value)} required /></div><Toggle label={t('expenseCash')} on={cash} onChange={setCash} /><div className="row end"><Button type="submit" busy={run.busy}>{t('save')}</Button></div></form></Sheet>}
    </div>
  )
}

function Bars({ report, weekly, money }: { report: Report; weekly: boolean; money: (n: number) => string }) {
  const i = useI18n(), { t } = i, [at, setAt] = useState<number | null>(null)
  const list: { date: string; to: string; revenue: number; visits: number }[] = []
  report.byDay.forEach((d, k) => { const j = weekly ? Math.floor(k / 7) : k; const x = list[j] ??= { date: d.date, to: d.date, revenue: 0, visits: 0 }; x.to = d.date; x.revenue += d.revenue; x.visits += d.visits })
  const top = Math.max(...list.map(d => d.revenue)), unit = 10 ** Math.floor(Math.log10(top || 1)), max = [1, 2, 2.5, 5, 10].map(k => k * unit).find(k => k >= top) ?? top, ticks = [1, .5, 0], every = Math.ceil(list.length / 6)
  const short = (d: string) => i.date(d, { day: 'numeric', month: 'short' }), label = (d: typeof list[number]) => d.to === d.date ? i.date(d.date, { weekday: 'short', day: 'numeric', month: 'short' }) : `${short(d.date)} – ${short(d.to)}`, tip = at === null ? null : list[at]
  return (
    <>
      <div className="chart" onPointerLeave={() => setAt(null)}>
        <div className="chart-y">{ticks.map(k => <span key={k} className="num" style={{ insetBlockEnd: k * 100 + '%' }}>{money(max * k)}</span>)}</div>
        <div className="chart-plot" role="group" tabIndex={0} aria-label={t('revenue')} onPointerMove={e => { const box = e.currentTarget.getBoundingClientRect(), x = (i.rtl ? box.right - e.clientX : e.clientX - box.left) / box.width; setAt(Math.min(list.length - 1, Math.max(0, Math.floor(x * list.length)))) }} onBlur={() => setAt(null)} onKeyDown={e => { const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (step) { e.preventDefault(); setAt(Math.min(list.length - 1, Math.max(0, (at ?? list.length) + step * (i.rtl ? -1 : 1)))) } }}>{ticks.map(k => <hr key={k} style={{ insetBlockEnd: k * 100 + '%' }} />)}
          {list.map((d, k) => <span key={d.date} className={at !== null && at !== k ? 'bar dim' : 'bar'}><motion.i initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: .45, ease, delay: k * .008 }} style={{ blockSize: d.revenue / max * 100 + '%' }} /></span>)}
          {tip && <div className="chart-tip" role="status" style={{ insetInlineStart: `clamp(76px, ${(at! + .5) / list.length * 100}%, calc(100% - 76px))` }}><b className="num">{money(tip.revenue)}</b><span>{label(tip)}</span><span>{t('visitsN', { n: tip.visits })}</span></div>}
        </div>
        <div className="chart-x">{list.map((d, k) => k % every === 0 && <span key={d.date} style={{ insetInlineStart: (k + .5) / list.length * 100 + '%' }}><bdi dir="ltr">{Number(d.date.slice(8))}/{Number(d.date.slice(5, 7))}</bdi></span>)}</div>
      </div>
      <details><summary>{t('asTable')}</summary><div className="scroll-x"><table className="table"><thead><tr><th>{t('date')}</th><th>{t('visits')}</th><th>{t('revenue')}</th></tr></thead><tbody>{[...list].reverse().map(d => <tr key={d.date}><th scope="row">{label(d)}</th><td>{d.visits}</td><td>{money(d.revenue)}</td></tr>)}</tbody></table></div></details>
    </>
  )
}

function Heat({ heat }: { heat: number[][] }) {
  const i = useI18n(), { t } = i, used = Array.from({ length: 24 }, (_, h) => h).filter(h => heat.some(d => d[h] > 0)), first = used[0], hours = Array.from({ length: used.at(-1)! - first + 1 }, (_, k) => first + k), max = Math.max(...heat.flat())
  const day = (k: number, weekday: 'short' | 'long') => i.date(`2026-02-0${k + 1}`, { weekday }), best = heat.flatMap((d, k) => d.map((n, h) => ({ k, h, n }))).sort((a, b) => b.n - a.n)[0]
  const [at, setAt] = useState<{ k: number; h: number; n: number } | null>(null), shown = at ?? best
  return (
    <section className="heat-box"><h2>{t('busiest')}</h2><p className="muted" aria-live="polite">{day(shown.k, 'long')} <bdi className="num">{i.time(shown.h * 60)}</bdi>{t('comma')}{t('visitsN', { n: shown.n })}</p>
      <div className="scroll-x" tabIndex={0} role="group" aria-label={t('busiest')}><table className="heat" onPointerLeave={() => setAt(null)}><thead><tr><td />{hours.map(h => <th key={h} className="num" scope="col">{h}</th>)}</tr></thead><tbody>{heat.map((row, k) => <tr key={k}><th scope="row">{day(k, 'short')}</th>{hours.map(h => <td key={h} onPointerEnter={() => setAt({ k, h, n: row[h] })} style={{ backgroundColor: row[h] ? `color-mix(in oklab, var(--ink) ${Math.round(6 + 94 * row[h] / max)}%, var(--sky))` : undefined }}><span className="sr">{row[h]}</span></td>)}</tr>)}</tbody></table></div></section>
  )
}
