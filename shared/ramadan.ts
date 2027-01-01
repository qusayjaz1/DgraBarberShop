import type { DateHours, Settings } from './types.ts'
import { addDays, shopNow, weekday } from './time.ts'

export interface RamadanPlan { from: string; to: string; open: number; close: number; /** Minutes the chairs stop before iftar, and start again after it. */ before: number; after: number; /** Barbers with a week of their own work these hours too. */ all: boolean }
export interface Spot { lat: number; lng: number }
export const BEFORE = [0, 5, 10, 15, 20, 30, 45, 60], AFTER = [15, 20, 30, 45, 60, 75, 90, 120]

/** The month of the Islamic calendar a day falls in. The moon may still move it by a day, so people can change what this says. */
const months = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { timeZone: 'UTC', month: 'numeric' })
const fasting = (date: string) => months.formatToParts(new Date(date + 'T00:00:00Z')).find(x => x.type === 'month')?.value === '9'
export function nextRamadan(today: string): { from: string; to: string } | null {
  if (!months.resolvedOptions().calendar.startsWith('islamic')) return null
  let from = today, to = today
  if (fasting(today)) while (fasting(addDays(from, -1))) from = addDays(from, -1)
  else { for (let n = 0; n < 360 && !fasting(from); n++) from = addDays(from, 1); to = from }
  while (fasting(addDays(to, 1))) to = addDays(to, 1)
  return fasting(from) ? { from, to } : null
}

/** Where the shop is. Without a spot on the map, the middle of the country is right to a minute or two. */
export const placeOf = (s: Pick<Settings, 'lat' | 'lng' | 'timezone'>): Spot | null => s.lat !== null && s.lng !== null ? { lat: s.lat, lng: s.lng } : ['Asia/Jerusalem', 'Asia/Hebron', 'Asia/Gaza'].includes(s.timezone) ? { lat: 32, lng: 35 } : null

/** Sunset on the shop's clock, in minutes. The usual formula for the sun, good to about two minutes. Null where it does not set. */
export function iftarAt(date: string, { lat, lng }: Spot, timezone: string): number | null {
  const rad = (d: number) => d * Math.PI / 180, sin = (d: number) => Math.sin(rad(d)), cos = (d: number) => Math.cos(rad(d))
  const day = Date.parse(date + 'T12:00:00Z') / 864e5 - 10957.5 - lng / 360, m = (357.5291 + .98560028 * day) % 360 // days since noon on 1 January 2000
  const along = (m + 1.9148 * sin(m) + .02 * sin(2 * m) + .0003 * sin(3 * m) + 282.9372) % 360, noon = day + .0053 * sin(m) - .0069 * sin(2 * along)
  const up = sin(along) * sin(23.4397), half = (sin(-.833) - sin(lat) * up) / (cos(lat) * Math.sqrt(1 - up * up))
  if (Math.abs(half) > 1) return null
  return shopNow(new Date(Math.round(((noon + Math.acos(half) / (2 * Math.PI) + 10957.5) * 1440)) * 60000), timezone).minute
}

/** The shop's special days with Ramadan in them. A day off stays off, and so does every day the owner set otherwise. What an earlier plan wrote is written anew. */
export function ramadanDates(s: Pick<Settings, 'hours' | 'dates' | 'lat' | 'lng' | 'timezone'>, p: RamadanPlan): DateHours[] {
  const own = s.dates.filter(d => d.iftar === undefined), out = [...own], spot = placeOf(s)
  for (let date = p.from; spot && date <= p.to; date = addDays(date, 1)) {
    const iftar = iftarAt(date, spot, s.timezone)
    if (iftar === null || s.hours[weekday(date)].closed || own.some(d => d.date === date)) continue
    const start = Math.max(p.open, Math.floor((iftar - p.before) / 5) * 5), end = Math.min(p.close, Math.ceil((iftar + p.after) / 5) * 5)
    out.push({ date, open: p.open, close: p.close, closed: false, rest: start < end ? { start, end } : null, iftar, ...(p.all && { all: true }) })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

/** The plan behind the days that are there, or nothing when there is none. */
export function planOf(dates: DateHours[]): RamadanPlan | null {
  const days = dates.filter(d => d.iftar !== undefined), a = days[0], pick = (list: number[], n: number) => list.filter(x => x <= n).at(-1) ?? list[0]
  if (!a) return null
  const with_ = days.find(d => d.rest), gap = with_ ? { before: pick(BEFORE, with_.iftar! - with_.rest!.start), after: pick(AFTER, with_.rest!.end - with_.iftar!) } : { before: 15, after: 45 }
  return { from: a.date, to: days.at(-1)!.date, open: a.open, close: a.close, ...gap, all: !!a.all }
}
