import { useEffect, useRef } from 'react'

/** A head from behind, drawn stroke by stroke. Changing `fade` runs the clipper across and re-cuts it. */
export type Fade = 'low' | 'mid' | 'high'
const CUT: Record<Fade, { full: number; skin: number }> = { low: { full: 385, skin: 478 }, mid: { full: 305, skin: 436 }, high: { full: 222, skin: 372 } }

const W = 600, H = 640, CX = 300
const HEAD = 'M300 74C392 74 446 142 446 238C446 300 436 352 416 396C404 424 392 444 383 466C378 474 222 474 217 466C208 444 196 424 184 396C164 352 154 300 154 238C154 142 208 74 300 74Z'
const NECK = 'M190 410C206 442 217 466 215 494C213 522 206 540 196 556L404 556C394 540 387 522 385 494C383 466 394 442 410 410Z'
const CAPE = 'M28 640C44 582 118 556 206 532C236 562 364 562 394 532C482 556 556 582 572 640Z'
const STRIP = 'M198 522C236 556 364 556 402 522L400 544C364 578 236 578 200 544Z'
const EAR_L = 'M176 268C138 252 120 268 122 298C124 328 142 356 176 344Z'
const EAR_R = 'M424 268C462 252 480 268 478 298C476 328 458 356 424 344Z'

interface Hair { x: number; y: number; dx: number; dy: number; long: number; tone: number }
interface Bit { x: number; y: number; vx: number; vy: number; a: number; spin: number }

let seed = 7
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
/** The fade climbs towards the temples, as it does on a real head. */
const lift = (x: number) => 46 * ((x - CX) / 146) ** 2
const ease = (t: number) => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2

function growHair(count: number): Hair[] {
  const ctx = document.createElement('canvas').getContext('2d')!, head = new Path2D(HEAD), list: Hair[] = []
  seed = 7
  while (list.length < count) {
    const x = 150 + rnd() * 300, y = 70 + rnd() * 420
    if (!ctx.isPointInPath(head, x, y)) continue
    // Hair grows out of a whorl near the crown, then falls.
    const rx = x - 316, ry = y - 176, r = Math.hypot(rx, ry) || 1, swirl = Math.max(0, 1 - r / 90) * 1.3
    const base = Math.atan2(ry / r + Math.min(1.1, r / 170), rx / r * 1.05) + swirl + (rnd() - .5) * .42
    list.push({ x, y, dx: Math.cos(base), dy: Math.sin(base), long: .6 + rnd() * .8, tone: rnd() })
  }
  return list.sort((a, b) => a.y - b.y)
}

export function FadeHead({ fade, intro = false, strokes = 5200, label }: { fade: Fade; intro?: boolean; strokes?: number; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null), hair = useRef<Hair[]>(null), shown = useRef<{ full: number; skin: number } | null>(null)

  useEffect(() => {
    const canvas = ref.current!, ctx = canvas.getContext('2d')!, target = CUT[fade]
    hair.current ??= growHair(strokes)
    const from = shown.current ?? (intro ? { full: 470, skin: 500 } : target), still = matchMedia('(prefers-reduced-motion: reduce)').matches || from === target
    const paths = Object.fromEntries(Object.entries({ HEAD, NECK, CAPE, STRIP, EAR_L, EAR_R }).map(([k, d]) => [k, new Path2D(d)]))
    const bits: Bit[] = []
    let frame = 0, began = 0, last = 0, clip = still ? 1 : 0

    const cutAt = (x: number) => {
      const edge = 130 + clip * 380, k = Math.min(1, Math.max(0, (edge - x) / 34))
      return { full: from.full + (target.full - from.full) * k - lift(x), skin: from.skin + (target.skin - from.skin) * k - lift(x) * .8 }
    }
    const draw = () => {
      const size = canvas.clientWidth, dpr = Math.min(2, devicePixelRatio || 1), scale = size / W
      if (canvas.width !== Math.round(size * dpr) || canvas.height !== Math.round(size * H / W * dpr)) { canvas.width = Math.round(size * dpr); canvas.height = Math.round(size * H / W * dpr) }
      ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0); ctx.clearRect(0, 0, W, H)
      // Ears
      ctx.fillStyle = '#c08460'; ctx.fill(paths.EAR_L); ctx.fill(paths.EAR_R)
      ctx.strokeStyle = '#93583a'; ctx.lineWidth = 3; ctx.lineCap = 'round'
      ctx.beginPath(); ctx.moveTo(136, 284); ctx.quadraticCurveTo(130, 312, 150, 336); ctx.moveTo(464, 284); ctx.quadraticCurveTo(470, 312, 450, 336); ctx.stroke()
      const skin = ctx.createLinearGradient(154, 0, 446, 0); skin.addColorStop(0, '#b0714c'); skin.addColorStop(.35, '#cb9069'); skin.addColorStop(.65, '#cb9069'); skin.addColorStop(1, '#b0714c')
      ctx.fillStyle = skin; ctx.fill(paths.NECK); ctx.fill(paths.HEAD)
      const shade = ctx.createLinearGradient(0, 455, 0, 545); shade.addColorStop(0, '#7d4a2e00'); shade.addColorStop(1, '#7d4a2eb0')
      ctx.fillStyle = shade; ctx.save(); ctx.clip(paths.NECK); ctx.fillRect(180, 440, 240, 120); ctx.restore()
      // The blend, column by column, so the clipper can change it as it passes
      ctx.save(); ctx.clip(paths.HEAD)
      for (let x = 150; x < 450; x += 6) {
        const c = cutAt(x + 3), g = ctx.createLinearGradient(0, c.full - 26, 0, c.skin)
        g.addColorStop(0, '#17130f'); g.addColorStop(.38, '#17130fc4'); g.addColorStop(.72, '#17130f52'); g.addColorStop(1, '#17130f00')
        ctx.fillStyle = g; ctx.fillRect(x, 60, 6.4, 450)
      }
      ctx.restore()
      // Strokes, batched by weight
      const dark: Path2D[] = [new Path2D(), new Path2D(), new Path2D(), new Path2D(), new Path2D()], light = new Path2D(), sheen = new Path2D()
      for (const h of hair.current!) {
        const c = cutAt(h.x), k = Math.min(1, (c.skin - h.y) / (c.skin - c.full))
        if (k <= .02) continue
        const crown = Math.max(0, 1 - h.y / 330), len = (1.6 + 15 * k ** 1.7) * h.long * (1 + crown * .8)
        const p = k > .92 && h.tone > .8 ? (h.x < 330 && h.y < 270 ? sheen : light) : dark[Math.min(4, Math.floor(k * 5))]
        p.moveTo(h.x, h.y); p.quadraticCurveTo(h.x + h.dx * len * .5, h.y + h.dy * len * .5 - k, h.x + h.dx * len, h.y + h.dy * len + k * 1.5)
      }
      dark.forEach((p, i) => { ctx.strokeStyle = `rgba(20,16,13,${.3 + i * .16})`; ctx.lineWidth = .9 + i * .22; ctx.stroke(p) })
      ctx.lineWidth = 1.3; ctx.strokeStyle = '#3d322a'; ctx.stroke(light); ctx.strokeStyle = '#65564a'; ctx.stroke(sheen)
      // Cape and neck strip
      ctx.fillStyle = '#0f3d2e'; ctx.fill(paths.CAPE)
      ctx.strokeStyle = '#ffffff1f'; ctx.lineWidth = 2; ctx.beginPath()
      for (const [a, b, c, d] of [[214, 566, 176, 640], [262, 580, 250, 640], [338, 580, 350, 640], [386, 566, 424, 640], [128, 562, 88, 640], [472, 562, 512, 640]]) { ctx.moveTo(a, b); ctx.quadraticCurveTo((a + c) / 2, b + 30, c, d) }
      ctx.stroke()
      ctx.fillStyle = '#f5f9f6'; ctx.fill(paths.STRIP)
      // Falling clippings
      ctx.strokeStyle = '#17130f'; ctx.lineWidth = 1.4
      for (const b of bits) { ctx.globalAlpha = Math.max(0, b.a); ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x + Math.cos(b.spin) * 7, b.y + Math.sin(b.spin) * 7); ctx.stroke() }
      ctx.globalAlpha = 1
      if (clip > 0 && clip < 1) drawClipper(ctx, 130 + clip * 380)
    }
    const drawClipper = (c: CanvasRenderingContext2D, x: number) => {
      const y = (target.full + target.skin) / 2 - lift(Math.min(446, Math.max(154, x))) + 14 + Math.sin(clip * 40) * 1.2
      c.save(); c.translate(x, y); c.rotate((x - CX) / 900); c.globalAlpha = Math.min(1, clip * 10, (1 - clip) * 10)
      c.fillStyle = '#dfe6e2'; c.beginPath(); c.roundRect(-25, -10, 50, 26, [3, 3, 0, 0]); c.fill()
      c.fillStyle = '#8d9b94'; for (let i = -23; i < 24; i += 5) c.fillRect(i, -18, 2.6, 10)
      c.fillStyle = '#12211b'; c.beginPath(); c.moveTo(-25, 14); c.lineTo(25, 14); c.bezierCurveTo(28, 60, 20, 90, 21, 158); c.quadraticCurveTo(0, 176, -21, 158); c.bezierCurveTo(-20, 90, -28, 60, -25, 14); c.fill()
      c.fillStyle = '#c81e2b'; c.beginPath(); c.roundRect(-5, 50, 10, 28, 5); c.fill()
      c.restore()
    }
    const step = (t: number) => {
      began ||= t + (shown.current ? 0 : 500); const dt = Math.min(32, t - last || 16) / 16; last = t
      const p = Math.min(1, Math.max(0, (t - began) / 1500)); clip = ease(p)
      if (p > 0 && p < 1) { const x = 130 + clip * 380; if (x > 158 && x < 442) for (let i = 0; i < 3; i++) bits.push({ x: x + rnd() * 30 - 15, y: target.full - lift(x) + rnd() * 70, vx: rnd() * 2 - .6, vy: rnd() * 1.5, a: 1, spin: rnd() * 6 }) }
      for (const b of bits) { b.vy += .32 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.spin += .12 * dt; if (b.y > 520) b.a -= .05 * dt }
      while (bits.length && bits[0].a <= 0) bits.shift()
      draw()
      if (p < 1 || bits.some(b => b.a > 0)) frame = requestAnimationFrame(step); else shown.current = target
    }
    const resize = new ResizeObserver(() => { if (canvas.clientWidth) draw() }); resize.observe(canvas)
    if (still) { shown.current = target; draw() } else frame = requestAnimationFrame(step)
    return () => { cancelAnimationFrame(frame); resize.disconnect(); shown.current = target }
  }, [fade, intro, strokes])

  return <canvas ref={ref} className="fade-head" role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={!label} />
}
