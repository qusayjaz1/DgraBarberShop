import { MemoryStore } from '../server/store.ts'
import { createApi } from '../server/api.ts'
import type { Sms } from '../server/notify.ts'
import type { Push, PushNote } from '../server/push.ts'

/** Tuesday 6 January 2026, 08:00 in Jerusalem (UTC+2). */
export const NOW = new Date('2026-01-06T06:00:00Z')
export const TODAY = '2026-01-06'
export const TOMORROW = '2026-01-07'

/** A phone's address for notifications. Real ones look like this. */
export const phone = (name: string) => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/' + name, keys: { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' } })

export function setup(opts: { smsOn?: boolean; now?: Date; setupCode?: string } = {}) {
  const store = new MemoryStore()
  const sent: { to: string; text: string }[] = []
  let now = opts.now ?? NOW
  const sms: Sms = { on: !!opts.smsOn, send: async (to, text) => { if (line.down) return false; sent.push({ to, text }); return true } }
  const line = { down: false }
  /** What reached a phone's notifications, and phones that no longer take any. */
  const rang: ({ to: string } & PushNote)[] = [], gone = new Set<string>()
  const push: Push = { key: async () => 'KEY', send: async (sub, note) => { const to = sub.endpoint.split('/').pop()!; if (gone.has(to)) return 'gone'; rang.push({ to, ...note }); return 'sent' } }
  const api = createApi({ store, sms, push, now: () => now, setupCode: opts.setupCode })
  const call = async (method: string, path: string, body?: unknown, token = '', ip = '1.1.1.1') => {
    const res = await api.fetch(new Request('https://shop.test/api/' + path, {
      method, headers: { 'content-type': 'application/json', 'x-real-ip': ip, ...(token ? { authorization: 'Bearer ' + token } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    }))
    const type = res.headers.get('content-type') ?? ''
    return { status: res.status, body: type.includes('json') ? await res.json() as any : await res.text() as any }
  }
  const owner = async () => (await call('POST', 'auth/setup', { pin: '482913' })).body.token as string
  const barber = async (token: string, id = 'b1', pin = '771204') => {
    await call('PUT', 'owner/barbers/' + id, { pin }, token)
    return (await call('POST', 'auth/login', { who: id, pin })).body.token as string
  }
  const book = (over: Record<string, unknown> = {}, ip?: string) => call('POST', 'bookings', {
    name: 'Sami', phone: '0591234567', serviceIds: ['svc1'], barberId: 'b1', date: TOMORROW, start: 600, lang: 'en', note: '', ...over,
  }, '', ip)
  return { store, rang, gone, api, call, sent, line, owner, barber, book, setNow: (d: Date) => { now = d } }
}
