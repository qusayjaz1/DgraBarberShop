import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { QuietHours } from '../../shared/types.ts'
import { MAX_QUIET } from '../../shared/quiet.ts'
import { hhmm, minutes } from '../../shared/time.ts'
import { useI18n } from '../lib/i18n.tsx'
import { Button, Field, Select } from '../ui.tsx'
import { useAct, useStaff } from './state.tsx'

/** The owner's quiet hours: which days, from when to when, and how much comes off. */
export function Quiet() {
  const i = useI18n(), { t } = i, { s } = useStaff(), act = useAct(), start = s.settings.quiet ?? [], [list, setList] = useState<QuietHours[]>(start), dirty = JSON.stringify(list) !== JSON.stringify(start)
  const set = (k: number, v: Partial<QuietHours>) => setList(l => l.map((q, n) => n === k ? { ...q, ...v } : q)), day = (d: number, weekday: 'short' | 'long') => i.date(`2026-02-0${d + 1}`, { weekday })
  return (
    <section className="stack"><div><h2>{t('quiet')}</h2><p className="muted">{t('quietHint')}</p></div>
      {list.map((q, k) => <fieldset key={k} className="panel stack quiet-row"><legend className="sr">{t('quiet')} {k + 1}</legend>
        <div className="row chips" role="group" aria-label={t('quietDays')}>{Array.from({ length: 7 }, (_, d) => <button key={d} type="button" className="chip" aria-pressed={q.days.includes(d)} aria-label={day(d, 'long')} onClick={() => set(k, { days: q.days.includes(d) ? q.days.filter(x => x !== d) : [...q.days, d].sort((a, b) => a - b) })}>{day(d, 'short')}</button>)}</div>
        <div className="quiet-times"><Field label={t('from')} type="time" step={900} required value={hhmm(q.start)} onChange={e => e.target.value && set(k, { start: minutes(e.target.value) })} /><Field label={t('to')} type="time" step={900} required value={hhmm(Math.min(1439, q.end))} onChange={e => e.target.value && set(k, { end: minutes(e.target.value) })} />
          <Select label={t('quietPercent')} value={String(q.percent)} onChange={v => set(k, { percent: Number(v) })} options={[...new Set([5, 10, 15, 20, 25, 30, 40, 50, q.percent])].sort((a, b) => a - b).map(n => ({ value: String(n), label: t('percentOff', { n }) }))} />
          <button type="button" className="icon-btn" aria-label={`${t('remove')}: ${t('quiet')} ${k + 1}`} onClick={() => setList(l => l.filter((_, n) => n !== k))}><Trash2 size={18} /></button></div></fieldset>)}
      <div className="row">{list.length < MAX_QUIET && <Button kind="line" onClick={() => setList(l => [...l, { days: [0, 1, 2, 3], start: 720, end: 900, percent: 20 }])}><Plus size={18} />{t('quietAdd')}</Button>}{dirty && <Button busy={act.busy} onClick={() => void act('PUT', 'owner/settings', { quiet: list }, t('saved'))}>{t('save')}</Button>}</div>
    </section>
  )
}
