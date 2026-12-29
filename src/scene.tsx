import { usePage } from './lib/router.ts'

/** The barber pole every sheet of glass stands in front of. It is one object on a plain wall, so the frost has something true to blur. */
export function Scene() {
  const desk = usePage().startsWith('staff')
  return <div className={desk ? 'scene at-desk' : 'scene'} aria-hidden="true"><div className="pole"><div className="pole-turn"><i /></div><b /></div></div>
}
