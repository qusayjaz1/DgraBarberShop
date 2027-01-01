import type { Lang } from '../../shared/types.ts'
import type { Word } from './words.ts'

/** Texts whose wording follows the number. Arabic has a form for one, two, a few and many; anything missing uses the ordinary text. */
export const counts: Partial<Record<Word, Record<Lang, Partial<Record<Intl.LDMLPluralRule, string>>>>> = {
  visitsN: { en: { one: '1 visit' }, ar: { one: 'زيارة واحدة', two: 'زيارتان', many: '{n} زيارة', other: '{n} زيارة' }, he: { one: 'ביקור אחד' } },
  loyaltyLeft: { en: { one: '1 more visit to a free cut' }, ar: { one: 'زيارة واحدة حتى الحلاقة المجانية', two: 'زيارتان حتى الحلاقة المجانية', many: '{n} زيارة حتى الحلاقة المجانية', other: '{n} زيارة حتى الحلاقة المجانية' }, he: { one: 'עוד ביקור אחד לתספורת חינם' } },
  blockAffects: { en: { one: '1 booking is inside this time. Move or cancel it.' }, ar: { one: 'حجز واحد ضمن هذا الوقت. انقله أو ألغه.', two: 'حجزان ضمن هذا الوقت. انقلهما أو ألغهما.', many: '{n} حجزاً ضمن هذا الوقت. انقلها أو ألغها.', other: '{n} حجز ضمن هذا الوقت. انقلها أو ألغها.' }, he: { one: 'תור אחד נופל בזמן הזה. צריך להזיז או לבטל אותו.' } },
  goalLeft: { en: { one: '{k} to go, with one day left to work.' }, ar: { one: 'بقي {k}، وبقي يوم عمل واحد.', two: 'بقي {k}. هذا {p} في اليوم، وبقي يوما عمل.', many: 'بقي {k}. هذا {p} في اليوم، وبقي {n} يوم عمل.', other: 'بقي {k}. هذا {p} في اليوم، وبقي {n} يوم عمل.' }, he: { one: 'נשארו {k}, ונשאר יום עבודה אחד.' } },
  everyWeeks: { en: {}, ar: { two: 'كل أسبوعين', many: 'كل {n} أسبوعاً', other: 'كل {n} أسبوع' }, he: { two: 'כל שבועיים' } },
  nShops: { en: { one: '1 shop' }, ar: { one: 'محل واحد', two: 'محلان', many: '{n} محلاً', other: '{n} محل' }, he: { one: 'מספרה אחת' } },
  nBarbers: { en: { one: '1 barber' }, ar: { one: 'حلاق واحد', two: 'حلاقان', many: '{n} حلاقاً', other: '{n} حلاق' }, he: { one: 'ספר אחד' } },
  nBookings: { en: { one: '1 booking' }, ar: { one: 'حجز واحد', two: 'حجزان', many: '{n} حجزاً', other: '{n} حجز' }, he: { one: 'תור אחד' } },
  nPeople: { en: { one: '1 person' }, ar: { one: 'شخص واحد', two: 'شخصان', many: '{n} شخصاً', other: '{n} شخص' }, he: { one: 'אדם אחד' } },
  forPeople: { en: { one: 'for one person' }, ar: { one: 'لشخص واحد', two: 'لشخصين', many: 'لـ {n} شخصاً', other: 'لـ {n} شخص' }, he: { one: 'לאדם אחד' } },
  affectedTitle: { en: { one: '1 booking is in that time' }, ar: { one: 'حجز واحد في هذا الوقت', two: 'حجزان في هذا الوقت', many: '{n} حجزاً في هذا الوقت', other: '{n} حجز في هذا الوقت' }, he: { one: 'תור אחד נופל בזמן הזה' } },
  affLeft: { en: { one: '1 booking still needs you' }, ar: { one: 'حجز واحد ما زال بحاجة إليك', two: 'حجزان ما زالا بحاجة إليك', many: '{n} حجزاً ما زالت بحاجة إليك', other: '{n} حجز ما زالت بحاجة إليك' }, he: { one: 'תור אחד עדיין מחכה לך' } },
  offerClash: { en: { one: '1 booking is already in this time. Move it first, or the groom cannot say yes.' }, ar: { one: 'حجز واحد في هذا الوقت. انقله أولاً وإلا لن يتمكن العريس من الموافقة.', two: 'حجزان في هذا الوقت. انقلهما أولاً وإلا لن يتمكن العريس من الموافقة.', many: '{n} حجزاً في هذا الوقت. انقلها أولاً وإلا لن يتمكن العريس من الموافقة.', other: '{n} حجز في هذا الوقت. انقلها أولاً وإلا لن يتمكن العريس من الموافقة.' }, he: { one: 'תור אחד כבר בזמן הזה. צריך להזיז אותו קודם, אחרת החתן לא יוכל לאשר.' } },
  trialFree: { en: { one: 'The first day is free.' }, ar: { one: 'اليوم الأول مجاني.', two: 'أول يومين مجانيان.', few: 'أول {n} أيام مجانية.', many: 'أول {n} يوماً مجانية.', other: 'أول {n} يوم مجانية.' }, he: { one: 'היום הראשון בחינם.' } },
  reviewsCount: { en: { one: '{a} out of 5 from 1 visit' }, ar: { one: '{a} من 5 من زيارة واحدة', two: '{a} من 5 من زيارتين', many: '{a} من 5 من {n} زيارة', other: '{a} من 5 من {n} زيارة' }, he: { one: '{a} מתוך 5 מביקור אחד' } },
  packLine: { en: {}, ar: { two: 'زيارتان بـ {p}', many: '{n} زيارة بـ {p}', other: '{n} زيارة بـ {p}' }, he: {} },
  depositAfter: { en: { one: 'After 1 missed visit' }, ar: { one: 'بعد زيارة فائتة واحدة', two: 'بعد زيارتين فائتتين' }, he: { one: 'אחרי תור אחד שלא הגיעו אליו' } },
  tillOpen: { en: { one: '1 visit is not finished yet, so the sum can still change.' }, ar: { one: 'زيارة واحدة لم تُنهَ بعد، فقد يتغير المجموع.', two: 'زيارتان لم تُنهيا بعد، فقد يتغير المجموع.', many: '{n} زيارة لم تُنهَ بعد، فقد يتغير المجموع.', other: '{n} زيارة لم تُنهَ بعد، فقد يتغير المجموع.' }, he: { one: 'תור אחד עוד לא הסתיים, ולכן הסכום עוד יכול להשתנות.' } },
  backTaken: { en: { one: '1 booking stayed out, because that chair is no longer free.' }, ar: { one: 'لم يُستعد حجز واحد لأن الكرسي لم يعد متاحاً.', two: 'لم يُستعد حجزان لأن الكرسي لم يعد متاحاً.', many: 'لم يُستعد {n} حجزاً لأن الكرسي لم يعد متاحاً.', other: 'لم يُستعد {n} حجز لأن الكرسي لم يعد متاحاً.' }, he: { one: 'תור אחד לא הוחזר, כי הכיסא כבר לא פנוי.' } },
  backLeft: { en: { one: '1 line stayed out, because it no longer fits.' }, ar: { one: 'لم يُستعد سطر واحد لأنه لم يعد مناسباً.', two: 'لم يُستعد سطران لأنهما لم يعودا مناسبين.', many: 'لم يُستعد {n} سطراً لأنها لم تعد مناسبة.', other: 'لم يُستعد {n} سطر لأنها لم تعد مناسبة.' }, he: { one: 'שורה אחת לא הוחזרה, כי היא כבר לא מתאימה.' } },
  passLeft: { en: { one: '1 of {m} visits left' }, ar: {}, he: { one: 'נשאר ביקור אחד מתוך {m}' } },
}
