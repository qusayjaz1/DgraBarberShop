import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Lang } from '../../shared/types.ts'
import { langOf, say } from '../../shared/lang.ts'
import { formatDate, hhmm, realDay } from '../../shared/time.ts'
import { counts } from './counts.ts'
import { he } from './he.ts'
import { words, type Word } from './words.ts'

export type { Word }
type Named = { name: string; nameAr: string; nameHe?: string }

/** Every text and format in one language. */
export function textsIn(lang: Lang) {
  const plural = new Intl.PluralRules(lang)
  const t = (key: Word, vars: Record<string, string | number> = {}) => ((typeof vars.n === 'number' ? counts[key]?.[lang][plural.select(vars.n)] : undefined) ?? (lang === 'he' ? he[key] : words[key][lang === 'ar' ? 1 : 0])).replace(/\{(\w+)\}/g, (m, k: string) => k in vars ? String(vars[k]) : m)
  return {
    lang, t, rtl: lang !== 'en',
    error: (e: unknown) => { const key = 'e_' + (e instanceof Error ? e.message : '') as Word; return t(key in words ? key : 'e_server') },
    of: (x?: Named | null) => say(x, 'name', lang),
    /** Any text kept in three languages, such as `text(barber, 'specialty')`. */
    text: (x: object | null | undefined, key: string) => say(x, key, lang),
    names: (items: Named[]) => items.map(x => say(x, 'name', lang)).join(lang === 'ar' ? ' و' : ' + '),
    date: (d: string, opts?: Intl.DateTimeFormatOptions) => formatDate(d, lang, opts),
    /** The day of the calendar a visit falls on, which after midnight is the one after its working day. */
    day: (d: string, start: number, opts?: Intl.DateTimeFormatOptions) => formatDate(realDay(d, start).date, lang, opts),
    time: hhmm,
    number: (n: number) => Math.round(n).toLocaleString('en-US'),
    money: (n: number, currency: string) => { const v = Math.round(n).toLocaleString('en-US'); return lang !== 'en' ? `\u2068${v} ${currency}\u2069` : `${currency}${v}` },
  }
}
export type I18n = ReturnType<typeof textsIn> & { setLang(l: Lang): void }
const Context = createContext<I18n>(null!)
export const useI18n = () => useContext(Context)

/** English unless this person chose otherwise. */
const stored = (): Lang => { try { return langOf(localStorage.getItem('lang')) } catch { return 'en' } }

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(stored)
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl'; try { localStorage.setItem('lang', lang) } catch { /* private mode */ } }, [lang])
  const value = useMemo(() => ({ ...textsIn(lang), setLang }), [lang])
  return <Context.Provider value={value}>{children}</Context.Provider>
}
