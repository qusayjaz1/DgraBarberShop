import { useSyncExternalStore } from 'react'
import { getToken, setToken } from '../lib/api.ts'

let version = 0
const listeners = new Set<() => void>()
/** Call after the token changes, so every staff screen reloads as that person. */
export const signedIn = () => { version++; listeners.forEach(f => f()) }
export const signOut = () => { setToken(''); signedIn() }
export function useSession() { const v = useSyncExternalStore(f => { listeners.add(f); return () => listeners.delete(f) }, () => version); return { signed: !!getToken(), version: v } }
