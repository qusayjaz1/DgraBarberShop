import type { Lang } from './types.ts'

/** English first: it is the main language and the fallback for anything left untranslated. */
export const langs: { id: Lang; label: string; dir: 'ltr' | 'rtl'; suffix: '' | 'Ar' | 'He' }[] = [
  { id: 'en', label: 'English', dir: 'ltr', suffix: '' }, { id: 'ar', label: 'العربية', dir: 'rtl', suffix: 'Ar' }, { id: 'he', label: 'עברית', dir: 'rtl', suffix: 'He' },
]
export const langOf = (v: unknown): Lang => v === 'ar' || v === 'he' ? v : 'en'

/** Reads `name`, `nameAr` or `nameHe`. A missing translation gives the English text, never a blank. */
export function say(x: object | null | undefined, key: string, lang: Lang): string {
  const o = (x ?? {}) as Record<string, unknown>
  return String(o[key + langs.find(l => l.id === lang)!.suffix] || o[key] || '')
}
