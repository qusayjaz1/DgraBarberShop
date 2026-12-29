import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { PublicConfig } from '../../shared/types.ts'
import { api } from './api.ts'
import { setMany, shopKey } from './router.ts'

/** Loads, then keeps fresh while the tab is visible. Failed refreshes keep the last good data. */
export function usePoll<T>(load: () => Promise<T>, everyMs: number, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null), [error, setError] = useState<Error | null>(null)
  const latest = useRef(load), turn = useRef(0)
  latest.current = load
  const refresh = useCallback(async () => {
    const mine = ++turn.current
    try { const d = await latest.current(); if (mine === turn.current) { setData(d); setError(null) } } catch (e) { if (mine === turn.current) setError(e as Error) }
  }, [])
  useEffect(() => {
    void refresh()
    const tick = () => { if (document.visibilityState === 'visible') void refresh() }
    const id = setInterval(tick, everyMs)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); turn.current++ }
  }, [refresh, everyMs, ...deps])
  return { data, error, refresh }
}

const Context = createContext<{ config: PublicConfig; refresh: () => Promise<void> }>(null!)
export const useShop = () => useContext(Context)
export function ShopProvider({ children, fallback }: { children: ReactNode; fallback: (error: Error | null, retry: () => void) => ReactNode }) {
  const { data, error, refresh } = usePoll(() => api<PublicConfig>('GET', 'config'), 30_000, [])
  if (data) setMany(data.shops > 1)
  return data ? <Context.Provider value={{ config: data, refresh }}>{children}</Context.Provider> : fallback(error, refresh)
}

/** A booking made on this phone. `wedding` marks a request that a shop still has to answer. */
export interface Ticket { code: string; phone: string; shop?: string; wedding?: boolean }
export const tickets = {
  all(): Ticket[] { try { const v = JSON.parse(localStorage.getItem('tickets') ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] } },
  /** The ones made in the shop being looked at. */
  here(): Ticket[] { return tickets.all().filter(x => (x.shop ?? '') === shopKey()) },
  add(t: Ticket) { t = { ...t, shop: t.shop ?? shopKey() }; tickets.write([t, ...tickets.all().filter(x => x.code !== t.code)].slice(0, 20)) },
  drop(code: string) { tickets.write(tickets.all().filter(x => x.code !== code)) },
  write(list: Ticket[]) { try { localStorage.setItem('tickets', JSON.stringify(list)) } catch { /* private mode */ } },
}
export const remembered = {
  get: (k: string) => { try { return localStorage.getItem('me:' + k) ?? '' } catch { return '' } },
  set: (k: string, v: string) => { try { v ? localStorage.setItem('me:' + k, v) : localStorage.removeItem('me:' + k) } catch { /* private mode */ } },
}

/** Shops this person marked. */
export const favourites = {
  all(): string[] { try { const v = JSON.parse(localStorage.getItem('favourites') ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] } },
  flip(id: string) { const l = favourites.all(), next = l.includes(id) ? l.filter(x => x !== id) : [...l, id]; try { localStorage.setItem('favourites', JSON.stringify(next)) } catch { /* private mode */ } return next },
}
