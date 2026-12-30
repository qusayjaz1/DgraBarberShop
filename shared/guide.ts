import type { GuideStep, Lang } from './types.ts'
import { langs } from './lang.ts'

export const guideSteps: GuideStep[] = ['contact', 'hours', 'services', 'team', 'share']

/** One field for a text that is kept in three languages, given how they stood when the form opened: it fills the reader's own, and the English too while nobody has written one. `stock` is the text a new shop comes with. */
export function inOwn(all: Record<string, string>, key: string, lang: Lang, text: string, stock = ''): Record<string, string> {
  const own = key + langs.find(l => l.id === lang)!.suffix, base = all[key]
  // Both the same and not in Latin letters: the English is only a copy from here.
  const copy = base === all[own] && /[\u0590-\u06ff]/.test(base)
  return { ...(!base || base === stock || copy ? { [key]: text } : {}), [own]: text }
}
