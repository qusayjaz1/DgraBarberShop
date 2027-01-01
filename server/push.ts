import type { Booking, Database, Lang, Message } from '../shared/types.ts'
import { say } from '../shared/lang.ts'
import { formatDate, hhmm, realDay } from '../shared/time.ts'
import type { Store } from './store.ts'

/** Where one phone takes its notifications, as the browser gives it. */
export interface PushSub { endpoint: string; keys: { p256dh: string; auth: string } }
export interface PushNote { title: string; body: string; /** The page a tap opens. */ url: string; /** A later note with the same tag takes the place of the earlier one. */ tag: string; lang: Lang }
export interface Push {
  /** What a browser needs to know who may write to it. */
  key(): Promise<string>
  /** `gone` means this phone will never take one again. */
  send(sub: PushSub, note: PushNote, o: { origin: string; /** Seconds a phone that is off may still get it. */ ttl: number }): Promise<'sent' | 'gone' | 'failed'>
}

type Bytes = Uint8Array<ArrayBuffer>
const text = (s: string): Bytes => new TextEncoder().encode(s) as Bytes
const join = (...parts: Bytes[]): Bytes => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length } return out }
const pack = (b: Bytes) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unpack = (s: string): Bytes => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))

/** The companies that carry notifications to phones: Google, Apple, Mozilla and Microsoft. The address comes from outside, and the server must not be talked into calling any other. */
const carriers = /^(fcm\.googleapis\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)*push\.services\.mozilla\.com|([\w-]+\.)*notify\.windows\.com)$/
export function readSub(v: any): PushSub | null {
  try {
    const url = new URL(typeof v?.endpoint === 'string' && v.endpoint.length < 1000 ? v.endpoint : ''), { p256dh, auth } = v.keys, key = unpack(p256dh)
    return url.protocol === 'https:' && !url.port && !url.username && !url.password && carriers.test(url.hostname) && key.length === 65 && key[0] === 4 && unpack(auth).length === 16 ? { endpoint: url.href, keys: { p256dh, auth } } : null
  } catch { return null }
}
/** One phone, once as a customer and once as staff, so turning one off leaves the other. Its address cannot be worked out from this. */
export async function deviceId(as: 'customer' | 'staff', endpoint: string) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', text(as + '|' + endpoint)))].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('')
}

const ecdh = { name: 'ECDH', namedCurve: 'P-256' }
async function derive(secret: Bytes, salt: Bytes, info: Bytes, length: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8))
}
/** Locks a message so that only that phone can read it, not the company that carries it (RFC 8291). */
export async function encrypt(message: string, to: PushSub['keys'], salt: Bytes = crypto.getRandomValues(new Uint8Array(16)), mine?: CryptoKeyPair): Promise<Bytes> {
  mine ??= await crypto.subtle.generateKey(ecdh, true, ['deriveBits']) as CryptoKeyPair
  const theirs = unpack(to.p256dh), own = new Uint8Array(await crypto.subtle.exportKey('raw', mine.publicKey))
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, ecdh, false, []) }, mine.privateKey, 256))
  const secret = await derive(shared, unpack(to.auth), join(text('WebPush: info\0'), theirs, own), 32)
  const key = await crypto.subtle.importKey('raw', await derive(secret, salt, text('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt'])
  const locked = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: await derive(secret, salt, text('Content-Encoding: nonce\0'), 12) }, key, join(text(message), new Uint8Array([2])))
  return join(salt, new Uint8Array([0, 0, 16, 0, own.length]), own, new Uint8Array(locked))
}

const signing = { name: 'ECDSA', namedCurve: 'P-256' }
/** Notifications without an account anywhere: the app makes its own key the first time and keeps it in the store. */
export function webPush(store: Store, now: () => Date = () => new Date(), call: (url: string, init: RequestInit) => Promise<Response> = fetch): Push {
  interface Keys { publicKey: string; privateKey: JsonWebKey }
  async function keys(): Promise<Keys> {
    for (;;) {
      const found = await store.get<Keys>('push-keys')
      if (found) return found.value
      const pair = await crypto.subtle.generateKey(signing, true, ['sign', 'verify']) as CryptoKeyPair
      await store.set('push-keys', { publicKey: pack(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))), privateKey: await crypto.subtle.exportKey('jwk', pair.privateKey) } satisfies Keys, null)
    }
  }
  return {
    key: async () => (await keys()).publicKey,
    async send(sub, note, { origin, ttl }) {
      try {
        const own = await keys(), url = new URL(sub.endpoint), part = (v: object) => pack(text(JSON.stringify(v)))
        const claims = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: url.origin, exp: Math.floor(now().getTime() / 1000) + 12 * 3600, sub: origin || 'https://localhost' })
        const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await crypto.subtle.importKey('jwk', own.privateKey, signing, false, ['sign']), text(claims))
        const r = await call(sub.endpoint, {
          method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(6000), body: await encrypt(JSON.stringify(note), sub.keys),
          headers: { Authorization: `vapid t=${claims}.${pack(new Uint8Array(signature))}, k=${own.publicKey}`, 'content-type': 'application/octet-stream', 'content-encoding': 'aes128gcm', TTL: String(ttl), Urgency: 'high' },
        })
        if (r.status === 404 || r.status === 410) return 'gone'
        if (!r.ok) console.error('Notification refused', url.hostname, r.status, (await r.text().catch(() => '')).slice(0, 200))
        return r.ok ? 'sent' : 'failed'
      } catch (e) { console.error('Notification not sent', e); return 'failed' }
    },
  }
}

// --- what they say -----------------------------------------------------------------------------------------------

type Text = Record<Lang, string>
/** Short, because a locked phone shows two lines. The shop's name is the title, so it is not repeated. */
export const customerTexts: Record<Exclude<Message['kind'], 'manual' | 'broadcast'> | 'hello', Text> = {
  hello: { en: 'Notifications are on. We tell you here.', ar: 'الإشعارات مفعّلة. سنخبرك هنا.', he: 'ההתראות פועלות. העדכונים יגיעו לכאן.' },
  confirm: { en: 'Booked: {date} at {time} with {barber}.', ar: 'تم الحجز: {date} الساعة {time} عند {barber}.', he: 'התור נקבע: {date} בשעה {time} אצל {barber}.' },
  tomorrow: { en: '{name}, your chair is booked for tomorrow at {time} with {barber}.', ar: '{name}، موعدك غداً الساعة {time} عند {barber}.', he: '{name}, התור מחר בשעה {time} אצל {barber}.' },
  reminder: { en: '{name}, see you {date} at {time} with {barber}.', ar: '{name}، موعدك {date} الساعة {time} عند {barber}.', he: '{name}, תזכורת: התור ב{date} בשעה {time} אצל {barber}.' },
  cancelled: { en: 'Your booking on {date} at {time} is cancelled. Tap to book again.', ar: 'أُلغي حجزك يوم {date} الساعة {time}. اضغط للحجز من جديد.', he: 'התור ב{date} בשעה {time} בוטל. אפשר לקבוע תור חדש כאן.' },
  moved: { en: 'Your booking is now {date} at {time} with {barber}.', ar: 'أصبح موعدك {date} الساعة {time} عند {barber}.', he: 'התור עודכן ל{date} בשעה {time} אצל {barber}.' },
  waitlist: { en: 'A chair just opened on {date}. First to book gets it.', ar: 'توفر كرسي يوم {date}. الأسبقية لمن يحجز أولاً.', he: 'התפנה מקום ב{date}. כל הקודם זוכה.' },
  next: { en: '{name}, you are next. Come back to the shop now.', ar: '{name}، دورك هو التالي. عد إلى المحل الآن.', he: '{name}, התור הבא שלך. כדאי לחזור למספרה עכשיו.' },
  queue: { en: '{name}, your chair is ready. Come on in.', ar: '{name}، كرسيك جاهز. تفضل.', he: '{name}, הכיסא מוכן. אפשר להיכנס.' },
  again: { en: '{name}, time for your next cut? Tap to pick a time for the same one.', ar: '{name}، حان وقت القصة التالية؟ اضغط لاختيار موعد للقصة نفسها.', he: '{name}, הגיע הזמן לתספורת הבאה? אפשר לבחור כאן מועד לאותה תספורת.' },
  back: { en: '{name}, it has been a while. Tap to pick a time for a fresh cut.', ar: '{name}، مضى وقت منذ آخر قصة. اضغط لاختيار موعد جديد.', he: '{name}, עבר זמן מהתספורת האחרונה. אפשר לבחור כאן מועד חדש.' },
  google: { en: '{name}, thanks for coming. A few words on Google help others find the shop.', ar: '{name}، شكراً لزيارتك. كلمات قليلة على Google تساعد الآخرين في إيجاد المحل.', he: '{name}, תודה על הביקור. כמה מילים ב-Google עוזרות לאחרים למצוא את המספרה.' },
  earlier: { en: '{name}, an earlier chair opened: {date} at {time} with {barber}. First to take it gets it.', ar: '{name}، توفر موعد أبكر: {date} الساعة {time} عند {barber}. الأسبقية لمن يأخذه أولاً.', he: '{name}, התפנה תור מוקדם יותר: {date} בשעה {time} אצל {barber}. כל הקודם זוכה.' },
  deposit: { en: '{name}, your deposit arrived. Your chair on {date} at {time} is kept.', ar: '{name}، وصل العربون. كرسيك محفوظ يوم {date} الساعة {time}.', he: '{name}, המקדמה התקבלה. הכיסא שמור ל{date} בשעה {time}.' },
  friend: { en: '{name}, your friend has been here. Your next visit costs less, thank you.', ar: '{name}، زارنا صديقك. زيارتك القادمة بسعر أقل، شكراً لك.', he: '{name}, מי ששלחת אלינו כבר ביקר כאן. הביקור הבא יעלה לך פחות, תודה.' },
  behind: { en: '{name}, the chair runs about {n} min behind today. Your visit at {time} starts around {later}.', ar: '{name}، الكرسي متأخر اليوم نحو {n} د. زيارتك الساعة {time} تبدأ قرابة {later}.', he: '{name}, יש היום עיכוב של כ-{n} דקות. התור של {time} יתחיל בערך ב-{later}.' },
  ontime: { en: '{name}, the chair is back on time. See you at {time}.', ar: '{name}، عاد الكرسي إلى موعده. نراك الساعة {time}.', he: '{name}, העיכוב הסתיים. נתראה בשעה {time}.' },
  offer: { en: 'The price for your wedding day on {date} is ready. Tap to answer.', ar: 'عرض السعر ليوم زفافك {date} جاهز. اضغط للرد.', he: 'ההצעה ליום החתונה ב{date} מוכנה. אפשר לענות כאן.' },
}
export type Ring = 'new' | 'moved' | 'off' | 'ask' | 'paid' | 'late' | 'coming'
export const staffTexts: Record<Ring, { title: Text; body: Text }> = {
  new: { title: { en: 'New booking', ar: 'حجز جديد', he: 'תור חדש' }, body: { en: '{name}, {date} at {time}. {service}, {barber}', ar: '{name}، {date} الساعة {time}. {service}، {barber}', he: '{name}, {date} בשעה {time}. {service}, {barber}' } },
  moved: { title: { en: 'Booking moved', ar: 'تغيّر موعد', he: 'תור הוזז' }, body: { en: '{name}, now {date} at {time}. {barber}', ar: '{name}، أصبح {date} الساعة {time}. {barber}', he: '{name}, עכשיו {date} בשעה {time}. {barber}' } },
  off: { title: { en: 'Booking cancelled', ar: 'أُلغي حجز', he: 'תור בוטל' }, body: { en: '{name}, {date} at {time}. {barber}', ar: '{name}، {date} الساعة {time}. {barber}', he: '{name}, {date} בשעה {time}. {barber}' } },
  paid: { title: { en: 'Deposit to check', ar: 'عربون للتحقق', he: 'מקדמה לבדיקה' }, body: { en: '{name} says the deposit for {date} at {time} is paid. Check, then confirm it.', ar: 'يقول {name} إن عربون {date} الساعة {time} دُفع. تحقق ثم أكّده.', he: 'התקבל עדכון מ{name}: המקדמה ל{date} בשעה {time} שולמה. כדאי לבדוק ולאשר.' } },
  late: { title: { en: 'Running late', ar: 'زبون متأخر', he: 'איחור לתור' }, body: { en: '{name} comes about {n} min late for {time}. {barber}', ar: '{name} يتأخر نحو {n} د عن موعد {time}. {barber}', he: '{name}: איחור של כ-{n} דקות לתור של {time}. {barber}' } },
  coming: { title: { en: 'On time after all', ar: 'سيصل في موعده', he: 'מגיעים בזמן' }, body: { en: '{name} comes at {time} as booked. {barber}', ar: '{name} يأتي الساعة {time} كما حجز. {barber}', he: '{name}: מגיעים ב-{time} כמו שנקבע. {barber}' } },
  ask: { title: { en: 'Wedding request', ar: 'طلب عرس', he: 'בקשה לחתונה' }, body: { en: '{name}, {date}. Tap to answer.', ar: '{name}، {date}. اضغط للرد.', he: '{name}, {date}. אפשר לענות כאן.' } },
}
export type NoteFacts = { name?: string; /** Minutes. */ n?: number } & Partial<Pick<Booking, 'date' | 'start' | 'barberId' | 'items'>>
export function compose(db: Database, t: string, f: NoteFacts, lang: Lang) {
  const values: Record<string, string> = {
    name: f.name ?? '', date: f.date ? formatDate(realDay(f.date, f.start ?? 0).date, lang) : '', time: f.start === undefined ? '' : hhmm(f.start), n: String(f.n ?? ''), later: f.start === undefined ? '' : hhmm(f.start + (f.n ?? 0)), barber: say(db.barbers.find(b => b.id === f.barberId), 'name', lang),
    service: (f.items ?? []).map(i => say(i, 'name', lang)).join(' + '),
  }
  return t.replace(/\{(\w+)\}/g, (_, k: string) => values[k] ?? '')
}
export const shopTitle = (db: Database, lang: Lang) => say(db.settings, 'shopName', lang)
