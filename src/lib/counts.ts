import type { Lang } from '../../shared/types.ts'
import type { Word } from './words.ts'

/** Texts whose wording follows the number. Arabic has a form for one, two, a few and many; anything missing uses the ordinary text. */
export const counts: Partial<Record<Word, Record<Lang, Partial<Record<Intl.LDMLPluralRule, string>>>>> = {
  visitsN: { en: { one: '1 visit' }, ar: { one: 'زيارة واحدة', two: 'زيارتان', many: '{n} زيارة', other: '{n} زيارة' }, he: { one: 'ביקור אחד' } },
  loyaltyLeft: { en: { one: '1 more visit to a free cut' }, ar: { one: 'زيارة واحدة حتى الحلاقة المجانية', two: 'زيارتان حتى الحلاقة المجانية', many: '{n} زيارة حتى الحلاقة المجانية', other: '{n} زيارة حتى الحلاقة المجانية' }, he: { one: 'עוד ביקור אחד לתספורת חינם' } },
  blockAffects: { en: { one: '1 booking is inside this time. Move or cancel it.' }, ar: { one: 'حجز واحد ضمن هذا الوقت. انقله أو ألغه.', two: 'حجزان ضمن هذا الوقت. انقلهما أو ألغهما.', many: '{n} حجزاً ضمن هذا الوقت. انقلها أو ألغها.', other: '{n} حجز ضمن هذا الوقت. انقلها أو ألغها.' }, he: { one: 'תור אחד נופל בזמן הזה. צריך להזיז או לבטל אותו.' } },
  everyWeeks: { en: {}, ar: { two: 'كل أسبوعين', many: 'كل {n} أسبوعاً', other: 'كل {n} أسبوع' }, he: { two: 'כל שבועיים' } },
}
