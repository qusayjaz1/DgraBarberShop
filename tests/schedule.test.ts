import { describe, expect, test } from 'vitest'
import { addDays, normalizePhone, shopNow, weekday } from '../shared/time.ts'
import { daySlots, dayStates } from '../shared/slots.ts'
import { freshDatabase } from '../server/db.ts'
import type { Booking } from '../shared/types.ts'

const db = () => freshDatabase('secret')
const at = (date: string, minute: number) => ({ date, minute })
const booking = (over: Partial<Booking>): Booking => ({
  id: 'x', code: 'X', customerId: 'c', name: 'A', phone: '1', lang: 'en', items: [], barberId: 'b1', date: '2026-01-07',
  start: 600, end: 630, price: 0, status: 'booked', source: 'online', note: '', createdAt: '', reminded: false, reviewed: false,
  cancelledBy: '', payment: null, cut: null, ...over,
})

describe('time', () => {
  test('"now" is the shop clock, not UTC', () => {
    expect(shopNow(new Date('2026-01-06T22:30:00Z'), 'Asia/Jerusalem')).toEqual({ date: '2026-01-07', minute: 30 })
  })
  test('days roll over months', () => { expect(addDays('2026-01-31', 1)).toBe('2026-02-01') })
  test('weekday does not depend on the machine zone', () => { expect(weekday('2026-01-06')).toBe(2) })
  test('local and international forms of one phone match', () => {
    expect(normalizePhone('059-123 4567', '970')).toBe('970591234567')
    expect(normalizePhone('+970 59 123 4567', '970')).toBe('970591234567')
    expect(normalizePhone('00970591234567', '970')).toBe('970591234567')
  })
  test('rejects something that is not a phone', () => { expect(normalizePhone('12', '970')).toBe('') })
})

describe('slots', () => {
  test('covers opening hours and ends before closing', () => {
    const s = daySlots(db(), { date: '2026-01-07', serviceIds: ['svc1'], barberId: 'b1', now: at('2026-01-06', 480) })
    expect(s[0].start).toBe(540)
    expect(s.at(-1)!.start).toBe(1260 - 30)
  })
  test('adds up the length of several services', () => {
    const s = daySlots(db(), { date: '2026-01-07', serviceIds: ['svc1', 'svc3'], barberId: 'b1', now: at('2026-01-06', 480) })
    expect(s.at(-1)!.start).toBeLessThanOrEqual(1260 - 50)
  })
  test('hides taken times and shows them again after a cancellation', () => {
    const d = db(); d.bookings.push(booking({}))
    const q = { date: '2026-01-07', serviceIds: ['svc1'], barberId: 'b1', now: at('2026-01-06', 480) }
    expect(daySlots(d, q).some(s => s.start > 570 && s.start < 630)).toBe(false)
    d.bookings[0].status = 'cancelled'
    expect(daySlots(d, q).some(s => s.start === 600)).toBe(true)
  })
  test('hides blocked time for one barber or for everyone', () => {
    const d = db(); d.blocks.push({ id: 'k', barberId: '', date: '2026-01-07', start: 540, end: 720, reason: '' })
    expect(daySlots(d, { date: '2026-01-07', serviceIds: ['svc1'], barberId: 'any', now: at('2026-01-06', 480) })[0].start).toBe(720)
  })
  test('never offers the past, and respects the notice period', () => {
    const s = daySlots(db(), { date: '2026-01-06', serviceIds: ['svc1'], barberId: 'b1', now: at('2026-01-06', 600) })
    expect(s[0].start).toBe(630)
    expect(daySlots(db(), { date: '2026-01-05', serviceIds: ['svc1'], barberId: 'b1', now: at('2026-01-06', 600) })).toEqual([])
  })
  test('"any" lists every barber free at that time', () => {
    const d = db(); d.bookings.push(booking({}))
    const s = daySlots(d, { date: '2026-01-07', serviceIds: ['svc1'], barberId: 'any', now: at('2026-01-06', 480) })
    expect(s.find(x => x.start === 600)!.barberIds).toEqual(['b2'])
  })
  test('skips a barber who does not do the service or is off that day', () => {
    const d = db(); d.barbers[0].serviceIds = ['svc3']
    d.barbers[1].hours = d.settings.hours.map((h, i) => i === 3 ? { ...h, closed: true } : h)
    expect(daySlots(d, { date: '2026-01-07', serviceIds: ['svc1'], barberId: 'any', now: at('2026-01-06', 480) })).toEqual([])
  })
  test('nothing further ahead than the shop allows', () => {
    const d = db(); d.settings.daysAhead = 5
    expect(daySlots(d, { date: '2026-01-20', serviceIds: ['svc1'], barberId: 'b1', now: at('2026-01-06', 480) })).toEqual([])
  })
  test('day strip tells closed from full', () => {
    const d = db(); d.settings.hours[3].closed = true
    d.blocks.push({ id: 'k', barberId: '', date: '2026-01-08', start: 0, end: 1440, reason: '' })
    d.bookings.push(booking({ date: '2026-01-09', start: 540, end: 1260 }))
    const days = dayStates(d, { serviceIds: ['svc1'], barberId: 'b1', now: at('2026-01-06', 480) })
    expect(days.slice(1, 5).map(x => x.state)).toEqual(['closed', 'closed', 'full', 'open'])
  })
})
