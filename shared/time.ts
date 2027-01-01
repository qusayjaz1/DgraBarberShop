import type { Lang } from './types.ts'

export interface Moment { date: string; minute: number }

export function shopNow(now: Date, timezone: string): Moment {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now).map(x => [x.type, x.value]))
  return { date: `${p.year}-${p.month}-${p.day}`, minute: Number(p.hour) * 60 + Number(p.minute) }
}
const utc = (date: string) => new Date(date + 'T00:00:00Z')
export const addDays = (date: string, n: number) => { const d = utc(date); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
export const weekday = (date: string) => utc(date).getUTCDay()
export const daysBetween = (a: string, b: string) => Math.round((utc(b).getTime() - utc(a).getTime()) / 864e5)
export const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(utc(s).getTime()) && utc(s).toISOString().startsWith(s)
export const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
export const minutes = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + m }

/** A working day may run past midnight, until six in the morning. Its minutes go on counting: 01:00 that night is 1500. */
export const LATEST = 1800
/** The day of the calendar and the time on the clock. Everything a customer reads says this, or they come a night too early. */
export const realDay = (date: string, minute: number): Moment => minute >= 1440 ? { date: addDays(date, 1), minute: minute - 1440 } : { date, minute }
/** A closing time as it was typed: not after the opening means the night after. */
export const closesAt = (open: number, close: number) => close <= open && close + 1440 <= LATEST ? close + 1440 : close
/** A time typed at the desk for a working day: 01:00 is that night when the day runs so late. */
export const workMinute = (day: { start: number; end: number } | null, minute: number) => day && minute < day.start && minute + 1440 < day.end ? minute + 1440 : minute

/** Digits only, with country code. Empty string when it cannot be a phone number. */
export function normalizePhone(raw: string, countryCode: string): string {
  const text = String(raw ?? '').trim().replace(/[٠-٩۰-۹]/g, c => String(c.charCodeAt(0) & 15))
  let d = text.replace(/\D/g, '')
  if (d.startsWith('00')) d = d.slice(2)
  else if (!text.startsWith('+') && d.startsWith('0')) d = countryCode + d.slice(1)
  else if (!text.startsWith('+') && (d.length === 9 || d.length === 10) && !d.startsWith(countryCode)) d = countryCode + d
  if (d.startsWith(countryCode + '0')) d = countryCode + d.slice(countryCode.length + 1)
  return d.length >= 9 && d.length <= 15 ? d : ''
}

const locale = (lang: Lang) => ({ en: 'en-GB', ar: 'ar-PS-u-nu-latn', he: 'he-IL' })[lang]
export const formatDate = (date: string, lang: Lang, opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) =>
  new Intl.DateTimeFormat(locale(lang), { ...opts, timeZone: 'UTC' }).format(utc(date))
