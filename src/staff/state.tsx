import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Booking, StaffState } from '../../shared/types.ts'
import { hhmm } from '../../shared/time.ts'
import { api } from '../lib/api.ts'
import { usePoll, useShop } from '../lib/data.tsx'
import { useI18n } from '../lib/i18n.tsx'
import { usePage } from '../lib/router.ts'
import { useRun, useToast } from '../ui.tsx'
import { signOut } from './session.ts'

interface Ctx { s: StaffState; owner: boolean; act: (method: string, path: string, body?: unknown, said?: string) => Promise<any>; refresh: () => Promise<void>; lookBack: (from: string) => void; open: (b: Booking) => void; opened: string; close: () => void }
const Context = createContext<Ctx>(null!)
export const useStaff = () => useContext(Context)

export function StaffProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const [from, setFrom] = useState(''), [opened, setOpened] = useState(''), toast = useToast(), i = useI18n(), shop = useShop(), hush = usePage() === 'staff-screen'
  const { data, error, refresh } = usePoll(() => api<StaffState>('GET', 'staff/state' + (from ? '?from=' + from : '')), 12_000, [from]), known = useRef<Set<string> | null>(null)
  useEffect(() => { if (error?.message === 'signIn') signOut() }, [error])
  useEffect(() => {
    if (!data) return
    // Customers read the waiting room screen, so nobody's full name pops up there.
    if (known.current && !hush) for (const b of data.bookings) if (!known.current.has(b.id) && b.source === 'online' && b.status === 'booked') toast(i.t('newBooking', { n: b.name, t: `${b.date === data.today && b.start < 1440 ? '' : i.day(b.date, b.start, { weekday: 'short', day: 'numeric' }) + ' '}${hhmm(b.start)}` }))
    known.current = new Set([...(known.current ?? []), ...data.bookings.map(b => b.id)])
  }, [data])
  if (!data) return fallback
  const act: Ctx['act'] = async (method, path, body, said) => { const r = await api(method, path, body); await refresh(); if (path.startsWith('owner/')) void shop.refresh(); if (said) toast(said); return r }
  return <Context.Provider value={{ s: data, owner: data.session.role === 'owner', act, refresh, lookBack: d => { if (!from || d < from) setFrom(d) }, open: b => setOpened(b.id), opened, close: () => setOpened('') }}>{children}</Context.Provider>
}

/** One-shot actions from a button: runs, refreshes, shows the error if any. */
export function useAct() { const run = useRun(), { act } = useStaff(); return Object.assign((method: string, path: string, body?: unknown, said?: string) => run(() => act(method, path, body, said)), { busy: run.busy, run }) }

export const whatsappLink = (phoneId: string, text = '') => `https://wa.me/${phoneId}${text ? '?text=' + encodeURIComponent(text) : ''}`
