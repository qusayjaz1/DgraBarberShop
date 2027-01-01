import type { DateHours, DayHours } from './types.ts'
import { addDays, weekday } from './time.ts'

/** Gives every day from one date to another the same hours. `usual` keeps the week's own hours, and a day usually closed stays closed. */
export function spread(dates: DateHours[], week: DayHours[] | null, from: string, to: string, hours: DayHours & Pick<DateHours, 'iftar' | 'all'> | 'usual', only?: DateHours['only']): DateHours[] {
  const out = dates.filter(d => d.date < from || d.date > to)
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const h = hours === 'usual' ? week?.[weekday(date)] : hours
    if (hours === 'usual' && (!only || !h || h.closed)) continue
    out.push({ ...h!, date, ...(only && !h!.closed && { only }) })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

export interface Stretch { from: string; to: string; closed: boolean; open: number; close: number; only: DateHours['only']; /** Ramadan, told to its last day. */ iftar?: boolean }
/** The special days of the next weeks, with days in a row that are the same told as one. */
export function comingUp(dates: DateHours[], today: string, days = 14): Stretch[] {
  const out: Stretch[] = []
  for (const d of dates.filter(d => d.date >= today).sort((a, b) => a.date.localeCompare(b.date))) {
    const last = out.at(-1), iftar = d.iftar !== undefined, same = last && addDays(last.to, iftar ? 3 : 1) >= d.date && !!last.iftar === iftar && last.closed === d.closed && (d.closed || (last.open === d.open && last.close === d.close && last.only === d.only))
    if (d.date > addDays(today, days) && !(same && iftar)) break
    if (same) last.to = d.date
    else out.push({ from: d.date, to: d.date, closed: d.closed, open: d.open, close: d.close, only: d.only, ...(iftar && { iftar }) })
  }
  return out
}
