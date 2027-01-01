import { dayFor } from '../../shared/slots.ts'
import { minutes, weekday, workMinute } from '../../shared/time.ts'
import { useI18n } from '../lib/i18n.tsx'
import { useStaff } from './state.tsx'

/** A time typed at the desk, as minutes of the working day: 01:00 is that night when the chair works so late. What was there before and did not change stays what it was. */
export function useWorkMinute() {
  const { s } = useStaff()
  return (date: string, barberId: string, time: string, was: { date: string; start: number }) => {
    const typed = time ? minutes(time) : 0, chair = s.barbers.find(b => b.id === barberId), shop = s.settings.dates.find(d => d.date === date) ?? s.settings.hours[weekday(date)]
    return was.date === date && was.start % 1440 === typed ? was.start : workMinute(chair ? dayFor(s, chair, date) : shop.closed ? null : { start: shop.open, end: shop.close }, typed)
  }
}
/** Says the day of the calendar, so a visit at one in the morning is not put on the wrong night. */
export function NightNote({ date, start }: { date: string; start: number }) {
  const i = useI18n()
  return start < 1440 ? null : <p className="note" role="status">{i.t('nightHint', { d: i.day(date, start), t: i.time(start) })}</p>
}
