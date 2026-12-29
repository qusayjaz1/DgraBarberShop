import type { Database, Session } from '../shared/types.ts'
import type { Store } from './store.ts'

const text = new TextEncoder()
const b64 = (bytes: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(bytes as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))

async function derive(pin: string, salt: Uint8Array) {
  const key = await crypto.subtle.importKey('raw', text.encode(pin), 'PBKDF2', false, ['deriveBits'])
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: 120_000 }, key, 256))
}
export async function hashPin(pin: string) { const salt = crypto.getRandomValues(new Uint8Array(16)); return `${b64(salt)}.${await derive(pin, salt)}` }
export async function pinMatches(pin: string, hash: string) {
  if (!hash) return false
  const [salt, expected] = hash.split('.'), actual = await derive(pin, unb64(salt))
  let diff = actual.length ^ expected.length
  for (let i = 0; i < actual.length; i++) diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i)
  return diff === 0
}

const hmacKey = (secret: string) => crypto.subtle.importKey('raw', text.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
interface Claims { who: string; v: number; exp: number }

export async function makeToken(secret: string, who: string, v: number, now: Date) {
  const body = b64(text.encode(JSON.stringify({ who, v, exp: now.getTime() + 30 * 864e5 } satisfies Claims)))
  return `${body}.${b64(await crypto.subtle.sign('HMAC', await hmacKey(secret), text.encode(body)))}`
}
/** What a token says, if this secret signed it and it has not run out. */
export async function openToken(secret: string, token: string, now: Date): Promise<Claims | null> {
  try {
    const [body, signature] = token.split('.')
    if (!await crypto.subtle.verify('HMAC', await hmacKey(secret), unb64(signature), text.encode(body))) return null
    const c = JSON.parse(new TextDecoder().decode(unb64(body))) as Claims
    return c.exp < now.getTime() ? null : c
  } catch { return null }
}

export const signToken = (db: Database, who: string, now: Date) => makeToken(db.secret, who, who === 'owner' ? db.ownerPinVersion : db.barbers.find(b => b.id === who)!.pinVersion, now)

export async function readToken(db: Database, token: string, now: Date): Promise<Session | null> {
  const c = await openToken(db.secret, token, now)
  if (!c) return null
  if (c.who === 'owner') return c.v === db.ownerPinVersion && db.ownerPinHash ? { role: 'owner', barberId: '', name: '' } : null
  const barber = db.barbers.find(b => b.id === c.who)
  return barber?.active && barber.pinVersion === c.v ? { role: 'barber', barberId: barber.id, name: barber.name } : null
}

/** Counts an attempt before it is judged, so parallel guesses cannot slip through. Returns false once over the limit. */
export async function allowAttempt(store: Store, bucket: string, who: string, limit: number, windowMs: number, now: Date) {
  const id = b64(await crypto.subtle.digest('SHA-256', text.encode(`${bucket}:${who}`))).slice(0, 22)
  const key = `rate/${bucket}/${id}`
  for (let i = 0; i < 20; i++) {
    const found = await store.get<{ n: number; until: number }>(key)
    const live = found && found.value.until > now.getTime() ? found.value : { n: 0, until: now.getTime() + windowMs }
    if (live.n >= limit) return { ok: false, key }
    if (await store.set(key, { n: live.n + 1, until: live.until }, found?.etag ?? null)) return { ok: true, key }
  }
  return { ok: false, key }
}
