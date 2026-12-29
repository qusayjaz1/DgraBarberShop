import { describe, expect, it } from 'vitest'
import { along, dropStart, slid, swipe } from '../src/lib/drag.ts'

describe('a swipe across a page', () => {
  it('goes to the next page when the finger moves left, and to the one before when it moves right', () => {
    expect(swipe({ dx: -90, dy: 5, ms: 300 }, false)).toBe(1)
    expect(swipe({ dx: 90, dy: 5, ms: 300 }, false)).toBe(-1)
  })
  it('is mirrored in Arabic and Hebrew', () => {
    expect(swipe({ dx: 90, dy: 5, ms: 300 }, true)).toBe(1)
    expect(swipe({ dx: -90, dy: 5, ms: 300 }, true)).toBe(-1)
  })
  it('counts a short quick flick, but not a short slow one', () => {
    expect(swipe({ dx: -40, dy: 0, ms: 60 }, false)).toBe(1)
    expect(swipe({ dx: -40, dy: 0, ms: 400 }, false)).toBe(0)
  })
  it('leaves scrolling alone', () => {
    expect(swipe({ dx: -90, dy: 80, ms: 200 }, false)).toBe(0)
    expect(swipe({ dx: 0, dy: 0, ms: 100 }, false)).toBe(0)
  })
})

describe('the payment slider', () => {
  it('moves with the reading direction and stays on its track', () => {
    expect(along(120, 300, false)).toBe(120)
    expect(along(-120, 300, true)).toBe(120)
    expect(along(-20, 300, false)).toBe(0)
    expect(along(900, 300, false)).toBe(300)
  })
  it('pays only at the end of the track', () => {
    expect(slid(300, 300)).toBe(true)
    expect(slid(282, 300)).toBe(true)
    expect(slid(240, 300)).toBe(false)
    expect(slid(0, 0)).toBe(false) // before it has a width
  })
})

describe('a booking dropped in the calendar', () => {
  const day = { first: 540, last: 1260, step: 15 }
  it('lands on the nearest step of the shop', () => {
    expect(dropStart(607, 30, day)).toBe(600)
    expect(dropStart(609, 30, day)).toBe(615)
  })
  it('stays inside the day that is shown, whole', () => {
    expect(dropStart(100, 30, day)).toBe(540)
    expect(dropStart(1255, 45, day)).toBe(1215)
  })
})
