import { usePage } from './lib/router.ts'

/** The barber pole every sheet of glass stands in front of. It is one object on a plain wall, so the frost has something true to blur. */
export function Scene() {
  const page = usePage(), desk = page.startsWith('staff') || page === 'admin'
  return <div className={desk ? 'scene at-desk' : 'scene'} aria-hidden="true"><div className="pole"><div className="pole-turn"><i /></div><b /></div></div>
}
