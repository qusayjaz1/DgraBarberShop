import type { Service, Style } from './types.ts'

/** The drawings the app ships with. A shop can use its own photo instead of any of them. */
export const arts = ['fade', 'quiff', 'buzz', 'side', 'curls', 'beard', 'slick', 'bald', 'crop', 'afro', 'knot', 'full'] as const
export type Art = typeof arts[number]

const cut = (art: Art, serviceId: string, name: string, nameAr: string, nameHe: string): Style => ({ id: 'cut-' + art, name, nameAr, nameHe, art, photo: '', serviceId, active: true })
export const defaultStyles = (): Style[] => [
  cut('fade', 'svc2', 'Skin fade', 'سكين فيد', 'סקין פייד'), cut('quiff', 'svc1', 'Quiff', 'كويف', 'קוויף'), cut('buzz', 'svc1', 'Buzz cut', 'حلاقة مكينة', 'תספורת מכונה'),
  cut('side', 'svc1', 'Side part', 'فرق جانبي', 'שביל בצד'), cut('curls', 'svc2', 'Curls and fade', 'كيرلي مع فيد', 'תלתלים ופייד'), cut('beard', 'svc3', 'Beard trim', 'تحديد لحية', 'עיצוב זקן'),
  cut('slick', 'svc1', 'Slick back', 'تسريح للخلف', 'משוך לאחור'), cut('bald', 'svc4', 'Clean head and beard', 'حلاقة كاملة مع لحية', 'גילוח ראש וזקן'), cut('crop', 'svc2', 'Textured crop', 'كروب', 'קרופ'),
  cut('afro', 'svc1', 'Round shape', 'أفرو', 'אפרו'), cut('knot', 'svc1', 'Long, tied up', 'طويل مربوط', 'ארוך אסוף'), cut('full', 'svc4', 'Fade and full beard', 'فيد مع لحية كاملة', 'פייד וזקן מלא'),
]

/** The cuts customers see, in the order that gives each its number. A cut whose service is hidden cannot be booked, so it is not on the wall. */
export const onWall = (styles: Style[], services: Service[]) => styles.filter(x => x.active && services.some(s => s.id === x.serviceId && s.active))
