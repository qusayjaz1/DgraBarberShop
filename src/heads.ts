import type { Art } from '../shared/cuts.ts'

/* The haircut poster: real heads with strands of hair, drawn in 3D by assets/heads/. Everything here is fixed artwork: no text from people goes in. */
interface Look { /** The backdrop behind it, a studio colour from tokens.css. */ tile: 'teal' | 'wine' | 'brass' | 'green' | 'navy' | 'plum'; /** Has no sides to fade. */ solid?: boolean }
const looks: Record<Art, Look> = {
  fade: { tile: 'teal' }, quiff: { tile: 'wine' }, buzz: { tile: 'brass', solid: true }, side: { tile: 'green' },
  curls: { tile: 'plum' }, beard: { tile: 'navy' }, slick: { tile: 'brass' }, bald: { tile: 'teal', solid: true },
  crop: { tile: 'green' }, afro: { tile: 'wine', solid: true }, knot: { tile: 'navy' }, full: { tile: 'plum' },
}
const lookOf = (art: string) => looks[art as Art] ?? looks.fade
export const tileOf = (art: string) => `var(--studio-${lookOf(art).tile})`
export const canFade = (art: string) => !lookOf(art).solid
