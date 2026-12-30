import { useSyncExternalStore } from 'react'
import { getToken, setToken } from '../lib/api.ts'
import { turnOff } from '../lib/push.ts'

let version = 0
const listeners = new Set<() => void>()
/** Call after the token changes, so every staff screen reloads as that person. */
export const signedIn = () => { version++; listeners.forEach(f => f()) }
/** The phone stops hearing about the shop too. That asks the server, so it goes first. */
export const signOut = () => { void turnOff('staff').catch(() => {}); setToken(''); signedIn() }
export function useSession() { const v = useSyncExternalStore(f => { listeners.add(f); return () => listeners.delete(f) }, () => version); return { signed: !!getToken(), version: v } }
