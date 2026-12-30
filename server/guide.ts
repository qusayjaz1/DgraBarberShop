import type { Database, Guide, GuideStep } from '../shared/types.ts'
import { guideSteps } from '../shared/guide.ts'
import { freshDatabase } from './db.ts'

const fresh = freshDatabase(''), same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
/** Steps where what a new shop comes with may be right, so the owner can just say so. The others are missing until they are filled in. */
export const canCheck = (step: unknown): step is GuideStep => step === 'hours' || step === 'services' || step === 'share'

/** Reads from the data itself what is still missing, so filling something in on any screen counts. */
export function guideFor(db: Database): Guide | null {
  const said = (x: string) => !!db.checked?.includes(x), s = db.settings
  const examples = db.barbers.filter(b => b.active && !b.pinHash && !b.photo && !said(b.id) && fresh.barbers.some(x => x.id === b.id && x.name === b.name)).map(b => b.id)
  const is: Record<GuideStep, boolean> = {
    contact: !!s.phone && [s.address, s.addressAr, s.addressHe, s.area, s.areaAr, s.areaHe].some(Boolean),
    hours: said('hours') || !same(s.hours, fresh.settings.hours),
    services: said('services') || !same(db.services, fresh.services),
    team: !examples.length && db.barbers.some(b => b.active),
    share: said('share'),
  }
  const done = guideSteps.filter(x => is[x])
  return done.length === guideSteps.length ? null : { done, examples }
}
