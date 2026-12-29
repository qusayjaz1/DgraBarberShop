import type { FadeHeight } from '../shared/types.ts'

/* The pictures in src/pictures/: one for each haircut, one more for each fade height, `@2` for the big stage, and four things for the shelf. */
const files = import.meta.glob<string>('./pictures/*.webp', { eager: true, import: 'default' }), file = (name: string) => files[`./pictures/${name}.webp`]
/** A fade height without a picture of its own is the one the haircut already shows. */
export const headPicture = (art: string, fade: FadeHeight | '' = '') => file(`${art}-${fade}`) ?? file(art) ?? file('fade')
export const bigHead = (art: string) => file(`${art}@2`)
const shelf = ['tin', 'bottle', 'oil', 'comb-pocket']
export const goodsPicture = (n: number) => file(shelf[n % shelf.length])
