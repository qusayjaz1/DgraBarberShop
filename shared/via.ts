import type { Via } from './types.ts'

export const vias: Via[] = ['google', 'instagram', 'poster', 'friend', 'card', 'back']
export const isVia = (v: unknown): v is Via => vias.includes(v as Via)
