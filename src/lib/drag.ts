import { useEffect, useRef, useState, type RefObject } from 'react'

/** Which way a finger asked to go: 1 for the next page, -1 for the one before, 0 for neither. "Next" follows the reading direction. */
export function swipe({ dx, dy, ms }: { dx: number; dy: number; ms: number }, rtl: boolean): -1 | 0 | 1 {
  const far = Math.abs(dx), flick = far > 28 && far / Math.max(1, ms) > .5
  if (far < Math.abs(dy) * 1.6 || !(far > 72 || flick)) return 0
  return (dx < 0) !== rtl ? 1 : -1
}
/** How far along a track the finger has pulled, never off either end. */
export const along = (dx: number, track: number, rtl: boolean) => Math.min(track, Math.max(0, rtl ? -dx : dx))
/** The end of the track, give or take what a thumb misses. */
export const slid = (at: number, track: number) => track > 0 && at >= track * .92
/** Where a dropped booking starts: on the shop's grid, and whole inside the hours shown. */
export const dropStart = (minute: number, length: number, day: { first: number; last: number; step: number }) => Math.max(day.first, Math.min(day.last - length, Math.round(minute / day.step) * day.step))

/** A tick under the finger, on phones that have one. */
export const tick = (ms = 10) => { try { navigator.vibrate?.(ms) } catch { /* not allowed here */ } }

/** Follows one pointer from the press to the release, wherever it goes. Returns a way to stop early. */
export function follow(e: { pointerId: number }, on: { move: (e: PointerEvent) => void; end: (e: PointerEvent | null) => void }) {
  const mine = (f: (e: PointerEvent) => void) => (x: PointerEvent) => { if (x.pointerId === e.pointerId) f(x) }
  const move = mine(on.move), up = mine(x => { stop(); on.end(x) }), lost = mine(() => { stop(); on.end(null) })
  const stop = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', lost) }
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', lost)
  return stop
}

/** Scrolls a bar of tabs just enough to show one of them, and never the page. */
export function reveal(box: HTMLElement, el: Element) {
  const a = box.getBoundingClientRect(), b = el.getBoundingClientRect(), gap = 24
  if (b.left < a.left + gap) box.scrollLeft += b.left - a.left - gap
  else if (b.right > a.right - gap) box.scrollLeft += b.right - a.right + gap
}

/** Slides a finger along a bar of tabs: `over` is the one under it, and letting go picks it. With `from`, only that one can be picked up. */
export function useTabDrag(box: RefObject<HTMLElement | null>, tabs: string, onPick: (n: number) => void, from?: number) {
  const [over, setOver] = useState<number | null>(null), stop = useRef<() => void>(undefined)
  useEffect(() => () => stop.current?.(), [])
  const onPointerDown = (e: React.PointerEvent) => {
    const bar = box.current, all = bar ? [...bar.querySelectorAll(tabs)] : [], start = all.findIndex(x => x.contains(e.target as Node))
    if (!bar || e.button !== 0 || start < 0 || (from !== undefined && start !== from)) return
    let at = start, moving = false
    stop.current?.()
    stop.current = follow(e, {
      move: x => {
        if (!moving) { if (Math.abs(x.clientX - e.clientX) < 8) return; moving = true; setOver(start) }
        const near = all.map((el, n) => { const r = el.getBoundingClientRect(); return { n, d: Math.abs(x.clientX - (r.left + r.right) / 2) - r.width / 2 } }).sort((a, b) => a.d - b.d)[0].n
        if (near !== at) { at = near; setOver(near); tick(); reveal(bar, all[near]) }
      },
      end: x => { setOver(null); if (moving && x && at !== start) onPick(at) },
    })
  }
  return { over, onPointerDown, onDragStart: (e: React.DragEvent) => e.preventDefault() }
}

/** What a page does with a swipe before the pages around it get it. Answers whether it took it. */
let inner: ((way: 1 | -1) => boolean) | null = null
export function useInnerSwipe(take: (way: 1 | -1) => boolean) {
  const now = useRef(take)
  now.current = take
  useEffect(() => { const mine = (way: 1 | -1) => now.current(way); inner = mine; return () => { if (inner === mine) inner = null } }, [])
}

/** Things that need the sideways move for themselves: a field being typed in, sliders, and anything that scrolls that way. */
function busyThere(el: Element | null, page: Element) {
  for (; el && el !== page; el = el.parentElement) {
    if (el.matches('input:focus, textarea:focus, dialog, .segments, .slide-pay')) return true
    if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true
  }
  return false
}

/** A page that moves with the finger, and gives way to its neighbour. `go` does nothing when there is none. `moves` names the part that follows the finger, when it is not the whole page. */
export function useSwipe(rtl: boolean, go: (way: 1 | -1) => void, moves?: string) {
  const stop = useRef<() => void>(undefined)
  useEffect(() => () => stop.current?.(), [])
  return (e: React.PointerEvent<HTMLElement>) => {
    const page = e.currentTarget, target = e.target as Element, sheet = (moves && page.querySelector<HTMLElement>(moves)) || page
    // The very edge of the screen belongs to the phone's own "back".
    if (e.pointerType !== 'touch' || !e.isPrimary || !page.contains(target) || e.clientX < 20 || e.clientX > innerWidth - 20 || busyThere(target, page)) return
    let moving = false
    const shift = (px: number, calm = false) => { sheet.style.transition = calm ? 'transform .28s cubic-bezier(.2, .7, .2, 1)' : 'none'; sheet.style.transform = px ? `translateX(${px}px)` : '' }
    stop.current?.()
    stop.current = follow(e, {
      move: x => {
        const dx = x.clientX - e.clientX, dy = x.clientY - e.clientY
        if (!moving) { if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.6) return; moving = true }
        shift(dx * .55)
      },
      end: x => {
        const way = moving && x ? swipe({ dx: x.clientX - e.clientX, dy: x.clientY - e.clientY, ms: x.timeStamp - e.timeStamp }, rtl) : 0
        if (moving) shift(0, true)
        if (way && !inner?.(way)) go(way)
      },
    })
  }
}
