import type { Booking, Database, Lang, Message, TemplateKey } from '../shared/types.ts'
import { langs, say } from '../shared/lang.ts'
import { formatDate, hhmm, realDay } from '../shared/time.ts'
import { newId } from './db.ts'
import { compose, customerTexts } from './push.ts'

export interface Sms {
  on: boolean
  send(to: string, text: string): Promise<boolean>
  /** Proves a phone webhook really came from the provider. */
  verify?(url: string, form: Record<string, string>, signature: string): Promise<boolean>
}

export function twilio(env: Record<string, string | undefined>): Sms {
  const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token, TWILIO_FROM_NUMBER: from } = env
  if (!sid || !token || !from) return { on: false, send: async () => false }
  return {
    on: true,
    async send(to, text) {
      try {
        const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
          method: 'POST', headers: { Authorization: 'Basic ' + btoa(`${sid}:${token}`), 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ To: to, From: from, Body: text }), signal: AbortSignal.timeout(8000),
        })
        return r.ok
      } catch { return false }
    },
    async verify(url, form, signature) {
      const data = url + Object.keys(form).sort().map(k => k + form[k]).join(''), enc = new TextEncoder()
      const key = await crypto.subtle.importKey('raw', enc.encode(token), { name: 'HMAC', hash: 'SHA-1' }, false, ['verify'])
      try { return await crypto.subtle.verify('HMAC', key, Uint8Array.from(atob(signature), c => c.charCodeAt(0)), enc.encode(data)) } catch { return false }
    },
  }
}

export interface Outgoing { customerId: string; name: string; kind: Message['kind']; text: string; bookingId?: string; /** Logged for the staff, not sent. */ hold?: boolean
  /** Phones that asked to be told, and what they show. One that arrives there needs no text. */
  devices?: string[]; note?: (lang: Lang) => string; url?: string; ttl?: number; pushed?: boolean }
type Facts = Partial<Pick<Booking, 'date' | 'start' | 'barberId' | 'items' | 'code' | 'id' | 'push'>> & { name: string; lang: Lang; /** This date and every later one of a standing appointment. */ andLater?: boolean }
const andLater: Record<Lang, string> = { en: ' and all your later dates', ar: ' وكل المواعيد بعده', he: ' וכל התורים שאחריו' }

export function fill(db: Database, template: string, f: Facts, link: string) {
  const barber = db.barbers.find(b => b.id === f.barberId)
  const values: Record<string, string> = {
    shop: say(db.settings, 'shopName', f.lang), name: f.name, link,
    date: f.date ? formatDate(realDay(f.date, f.start ?? 0).date, f.lang) + (f.andLater ? andLater[f.lang] : '') : '', time: f.start === undefined ? '' : hhmm(f.start),
    barber: say(barber, 'name', f.lang), service: (f.items ?? []).map(i => say(i, 'name', f.lang)).join(' + '), code: f.code ?? '',
  }
  return template.replace(/\{(\w+)\}/g, (_, k: string) => values[k] ?? '')
}

const templates = (db: Database, lang: Lang) => db.settings[`templates${langs.find(l => l.id === lang)!.suffix}`]

export function fromTemplate(db: Database, kind: TemplateKey, f: Facts & { customerId: string }, link: string): Outgoing {
  return { customerId: f.customerId, name: f.name, kind, bookingId: f.id, devices: f.push, note: lang => compose(db, customerTexts[kind as keyof typeof customerTexts][lang], f, lang), text: fill(db, templates(db, f.lang)[kind] || db.settings.templates[kind], f, link) }
}

/** Palestinian and Israeli mobiles share one calling area, so a shop with either code reaches both. */
export function reachable(phone: string, countryCode: string) {
  const near = ['970', '972'].includes(countryCode) ? ['970', '972'] : [countryCode]
  return near.some(code => phone.startsWith(code))
}

export async function deliver(sms: Sms, out: Outgoing[], now: Date): Promise<Message[]> {
  const log: Message[] = []
  for (let i = 0; i < out.length; i += 5) {
    log.push(...await Promise.all(out.slice(i, i + 5).map(async m => ({
      id: newId(), to: m.customerId, name: m.name, kind: m.kind, text: m.text, createdAt: now.toISOString(),
      ...(m.pushed ? { by: 'push' as const } : {}), status: m.pushed ? 'sent' as const : !sms.on || m.hold ? 'notSent' as const : await sms.send('+' + m.customerId, m.text) ? 'sent' as const : 'failed' as const,
    }))))
  }
  return log
}
