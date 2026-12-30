import { Banknote, Coins, RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { addDays } from '../../shared/time.ts'
import { expectedIn, pieces } from '../../shared/till.ts'
import type { Till } from '../../shared/types.ts'
import { api } from '../lib/api.ts'
import { useI18n } from '../lib/i18n.tsx'
import { Button, Field, Segments, Sheet, Toggle, useRun } from '../ui.tsx'
import { useStaff } from './state.tsx'

const whole = (v: string) => /^\d{1,7}$/.test(v.trim()) ? Number(v) : null

/** On the evening of a day with money in it, or the morning after it was forgotten. */
export function TillCard() {
  const i = useI18n(), { t } = i, { s } = useStaff(), [open, setOpen] = useState('')
  return <>{s.toClose && <section className="panel row between" aria-label={t('tillTitle')}><div className="grow"><h2>{t(s.toClose === s.today ? 'tillDue' : 'tillDueBack')}</h2><p className="muted">{t('tillDueText')}</p></div><Button onClick={() => setOpen(s.toClose)}><Banknote size={18} />{t('tillClose')}</Button></section>}
    {open && <TillSheet day={open} onClose={() => setOpen('')} />}</>
}

/** The count at the end of the day: what should be in the till, what is, and what stays for tomorrow. */
export function TillSheet({ day, onClose, onDone }: { day: string; onClose: () => void; onDone?: () => Promise<void> }) {
  const i = useI18n(), { t } = i, { s } = useStaff(), yesterday = addDays(s.today, -1), [date, setDate] = useState(day), [till, setTill] = useState<Till | null>(null), run = useRun()
  const load = async (d: string) => setTill(await api<Till>('GET', 'owner/till?date=' + d))
  useEffect(() => { setTill(null); void run(() => load(date)) }, [date])
  const days = [...new Set([s.today, yesterday, day])].map(value => ({ value, label: value === s.today ? t('today') : value === yesterday ? t('tillYesterday') : i.date(value, { weekday: 'short', day: 'numeric', month: 'short' }) }))
  return (
    <Sheet title={t('tillTitle')} onClose={onClose}>
      <Segments label={t('date')} value={date} onChange={setDate} options={days} />
      {!till ? <p className="empty">{t('loading')}</p> : <Count key={date} till={till} reload={() => load(date)} onDone={async () => { await onDone?.(); onClose() }} />}
    </Sheet>
  )
}

function Count({ till, reload, onDone }: { till: Till; reload: () => Promise<void>; onDone: () => Promise<void> }) {
  const i = useI18n(), { t } = i, { s, act } = useStaff(), run = useRun(), was = till.closing, money = (n: number) => `\u2066${n < 0 ? '−' : ''}\u2069${i.money(Math.abs(n), s.settings.currency)}`
  const [opening, setOpening] = useState(String(till.opening)), [out, setOut] = useState(String(was?.out ?? 0)), [tipsIn, setTipsIn] = useState(till.tipsIn), [counted, setCounted] = useState(was ? String(was.counted) : ''), [left, setLeft] = useState<string | null>(was ? String(was.left) : null), [note, setNote] = useState(was?.note ?? '')
  const list = pieces(s.settings.currency), [byPiece, setByPiece] = useState(false), [many, setMany] = useState<Record<number, string>>({})
  const tally = (piece: number, v: string) => { const next = { ...many, [piece]: v }; setMany(next); setCounted(String(list.reduce((n, p) => n + p * (whole(next[p] ?? '') ?? 0), 0))) }
  const start = whole(opening), gone = whole(out), have = whole(counted), ready = start !== null && gone !== null, expected = ready ? expectedIn({ ...till, opening: start, out: gone, tipsIn }) : null, off = expected !== null && have !== null ? have - expected : null
  // Unless told otherwise, tomorrow starts with as much as today did.
  const stay = left !== null ? whole(left) : have !== null && start !== null ? Math.min(have, start) : null, tooMuch = stay !== null && have !== null && stay > have
  const num = (label: string, value: string, set: (v: string) => void, hint?: string, error?: string) => <Field label={label} hint={hint} error={error} type="number" inputMode="numeric" min={0} step={1} dir="ltr" value={value} onChange={e => set(e.target.value)} />
  const line = (name: string, n: number) => <div><dt>{name}</dt><dd className="num">{money(n)}</dd></div>
  const save = () => void run(async () => {
    try { await act('PUT', 'owner/till/' + till.date, { opening: start, out: gone, tipsIn, counted: have, left: stay, note, expected }, t('tillDone')) } catch (e) { if ((e as Error).message === 'tillMoved') await reload(); throw e }
    await onDone()
  })
  return (
    <form className="stack" onSubmit={e => { e.preventDefault(); save() }}>
      {was && <p className="notice">{t('tillAgain', { n: money(was.counted) })}</p>}
      {till.open > 0 && <p className="notice">{t('tillOpen', { n: till.open })}</p>}
      <h3>{t('tillShould')}</h3>
      <div className="grid2">{num(t('tillOpening'), opening, setOpening)}{num(t('tillOut'), out, setOut, t('tillOutHint'))}</div>
      <dl className="receipt">{line(t('tillCash'), till.cash)}{till.tips > 0 && tipsIn && line(t('tillTips'), till.tips)}{till.spent > 0 && line(t('tillSpent'), -till.spent)}<div className="sum"><dt>{t('tillExpected')}</dt><dd className="num">{expected === null ? '' : money(expected)}</dd></div></dl>
      {till.tips > 0 && <Toggle label={t('tillTipsIn', { n: i.money(till.tips, s.settings.currency) })} on={tipsIn} onChange={setTipsIn} />}
      <h3>{t('tillThere')}</h3>
      {num(t('tillCounted'), counted, v => { setCounted(v); setMany({}) })}
      {list.length > 0 && <div><Button kind="line" small aria-expanded={byPiece} onClick={() => setByPiece(!byPiece)}><Coins size={16} />{t('tillPieces')}</Button></div>}
      {byPiece && <div className="pieces" role="group" aria-label={t('tillPieces')}>{list.map(p => <label key={p}><span className="num">{i.money(p, s.settings.currency)}</span><input type="number" inputMode="numeric" min={0} step={1} dir="ltr" placeholder="0" value={many[p] ?? ''} onChange={e => tally(p, e.target.value)} /></label>)}</div>}
      <p className={off === null ? 'muted' : off ? 'notice till-off' : 'till-off ok'} role="status">{off === null ? t('tillType') : off === 0 ? t('tillFits') : t(off < 0 ? 'tillShort' : 'tillOver', { n: i.money(Math.abs(off), s.settings.currency) })}</p>
      <div className="grid2">{num(t('tillLeft'), left ?? (stay === null ? '' : String(stay)), setLeft, stay !== null && have !== null && !tooMuch ? t('tillTake', { n: i.money(have - stay, s.settings.currency) }) : undefined, tooMuch ? t('e_tillLeft') : '')}<Field label={t('cNote')} value={note} onChange={e => setNote(e.target.value)} dir="auto" maxLength={160} /></div>
      {(till.card > 0 || till.transfer > 0) && <><dl className="receipt">{till.card !== 0 && line(t('card'), till.card)}{till.transfer !== 0 && line(t('transfer'), till.transfer)}</dl><p className="muted small">{t('tillCardHint')}</p></>}
      <div className="row end"><Button type="submit" busy={run.busy} disabled={have === null || stay === null || tooMuch || expected === null}>{t('tillClose')}</Button></div>
    </form>
  )
}

/** The days that were counted, newest first, with what was missing or extra. */
export function Closings({ from, onOpen }: { from: string; onOpen: (date: string) => void }) {
  const i = useI18n(), { t } = i, { s } = useStaff(), list = s.closings.filter(c => c.date >= from).sort((a, b) => b.date.localeCompare(a.date)), sum = list.reduce((n, c) => n + c.counted - c.expected, 0), money = (n: number) => i.money(n, s.settings.currency), [all, setAll] = useState(false)
  const said = (n: number) => n ? t(n < 0 ? 'tillShort' : 'tillOver', { n: money(Math.abs(n)) }) : t('tillFits'), may = addDays(s.today, -7)
  return (
    <section className="stack"><div className="row between"><h2>{t('tillDays')}</h2><Button small kind="line" onClick={() => onOpen(s.toClose || s.today)}><Banknote size={16} />{t('tillClose')}</Button></div>
      {!list.length ? <p className="empty">{t('tillNone')}</p> : <><p className="muted">{t('tillSum')} <b>{said(sum)}</b></p>
        <ul className="rows">{(all ? list : list.slice(0, 7)).map(c => <li key={c.date} className="line still"><span className="grow"><b>{i.date(c.date, { weekday: 'short', day: 'numeric', month: 'short' })}</b><small>{t('tillCounted')} <span className="num">{money(c.counted)}</span>{c.note && <>{t('comma')}<bdi>{c.note}</bdi></>}</small>{c.changed && <small>{t('tillChanged')}</small>}</span><span className={`status ${c.counted === c.expected ? 'status-done' : 'status-noshow'} num`}>{said(c.counted - c.expected)}</span>{c.date >= may && <button type="button" className="icon-btn" title={t('tillRecount')} aria-label={`${t('tillRecount')}: ${i.date(c.date, { day: 'numeric', month: 'long' })}`} onClick={() => onOpen(c.date)}><RotateCcw size={18} /></button>}</li>)}</ul>
        {list.length > 7 && !all && <div><Button small kind="quiet" onClick={() => setAll(true)}>{t('tillMore')}</Button></div>}</>}</section>
  )
}
