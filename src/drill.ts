/** The opening, drawn for one moment in time: the barber pole pops up, spins like a drill, its colours swirl over the page, the face pops out of the middle, and the middle opens onto the site.
 *  Everything follows from `t` in seconds, so any frame can be drawn on its own. */
export const LONG = 3.8, ARRIVE = 3.05
const RED = '#d93a22', WHITE = '#fff', BLUE = '#5fa8e6', INK = '#1a1c2e', STRIPES = [RED, WHITE, BLUE, WHITE], TAU = Math.PI * 2
const clamp = (x: number) => Math.min(1, Math.max(0, x)), part = (t: number, a: number, b: number) => clamp((t - a) / (b - a)), soft = (x: number) => x * x * (3 - 2 * x), out = (x: number) => 1 - (1 - x) ** 3
/** Past the mark and back, like something on a spring. */
const pop = (x: number) => x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2 ** (-9 * x) * Math.sin((x * 9 - .75) * TAU / 3.2) * -1 * (x < .02 ? x / .02 : 1)

/** How far the stripes have run, in stripe sets. At most 1.1 a second, because a set is two light and dark changes and more than three of those a second can hurt people with photosensitive epilepsy. */
const run = (t: number) => t < .5 ? t * .3 : t < 1.2 ? .15 + (t - .5) * .3 + .57 * (t - .5) ** 2 : .64 + (t - 1.2) * 1.1
/** One set of stripes, in pole widths. Long, so a safe speed still looks fast. */
const SET = 2.5

/** A pole seen from the side. A line that winds round a cylinder looks like half a wave, which is what makes it read as turning. */
function pole(c: CanvasRenderingContext2D, x: number, foot: number, w: number, h: number, turn: number, blur: number) {
  const r = w / 2, tip = w * .95, top = foot - h, body = foot - tip, set = w * SET, wide = (y: number) => y < body ? r : r * Math.max(0, (foot - y) / tip) ** .8
  const side = () => { c.beginPath(); c.moveTo(x - r, top); c.lineTo(x - r, body); for (let k = 0; k <= 12; k++) { const y = body + tip * k / 12; c.lineTo(x - wide(y), y) } for (let k = 12; k >= 0; k--) { const y = body + tip * k / 12; c.lineTo(x + wide(y), y) } c.lineTo(x + r, top); c.closePath() }
  c.save(); side(); c.clip(); c.fillStyle = WHITE; c.fillRect(x - r, top, w, h)
  const from = -((turn % 1) + 1) % 1
  for (let n = -1; n * set / 4 < h + set * 2; n++) {
    const y0 = top + (n + from * 4) * set / 4 - set / 2, colour = STRIPES[((n % 4) + 4) % 4]
    if (colour === WHITE) continue
    // Two soft copies either side stand in for the smear of a fast turn.
    for (const [shift, a] of blur > .05 ? [[-.16 * blur, .45], [.16 * blur, .45], [0, 1 - .35 * blur]] : [[0, 1]]) {
      c.globalAlpha = a; c.fillStyle = colour; c.beginPath()
      for (const edge of [0, 1]) for (let q = 0; q <= 14; q++) { const f = (edge ? 14 - q : q) / 14 * Math.PI - Math.PI / 2, y = y0 + (edge + shift) * set / 4 - f / Math.PI * set * .55, X = x + Math.sin(f) * wide(y); if (!edge && !q) c.moveTo(X, y); else c.lineTo(X, y) }
      c.fill()
    }
  }
  c.globalAlpha = 1
  const g = c.createLinearGradient(x - r, 0, x + r, 0); for (const [at, v] of [[0, 'rgb(26 28 46 / .42)'], [.22, 'rgb(26 28 46 / .04)'], [.32, 'rgb(255 255 255 / .75)'], [.42, 'rgb(255 255 255 / .12)'], [.62, 'rgb(26 28 46 / .02)'], [1, 'rgb(26 28 46 / .46)']] as const) g.addColorStop(at, v)
  c.fillStyle = g; c.fillRect(x - r, top, w, h); c.restore()
  // Steel: a collar where the point begins, a cap and a ball on top.
  const steel = c.createLinearGradient(x - r * 1.2, 0, x + r * 1.2, 0); for (const [at, v] of [[0, '#6f7196'], [.2, '#c9cce0'], [.34, '#fff'], [.5, '#b4b7d2'], [.8, '#7f82a6'], [1, '#55577c']] as const) steel.addColorStop(at, v)
  c.fillStyle = steel
  for (const [y, k, high] of [[body - w * .1, 1.16, .2], [top - w * .16, 1.2, .26], [top - w * .3, .9, .16]]) { c.beginPath(); c.roundRect(x - r * k, y, w * k, w * high, w * .06); c.fill() }
  const ball = c.createRadialGradient(x - w * .12, top - w * .66, w * .03, x, top - w * .56, w * .34); ball.addColorStop(0, '#fff'); ball.addColorStop(.45, '#c9cce0'); ball.addColorStop(1, '#5d6086')
  c.fillStyle = ball; c.beginPath(); c.arc(x, top - w * .56, w * .32, 0, TAU); c.fill()
}

const ARMS = 8
/** Eight arms of colour thrown off the point. Each reaches its own way ahead of the next, like paint, until together they cover the page. */
function swirl(c: CanvasRenderingContext2D, x: number, y: number, full: number, reach: number, turn: number) {
  if (reach <= 0) return
  const bend = (r: number) => 1.5 * Math.log1p(r / full * 5)
  const solid = full * Math.max(0, reach - .42)
  for (let k = 0; k < ARMS; k++) {
    const R = Math.min(full * 1.3, full * reach * (1 + .3 * Math.sin(k * 2.4 + 1) * (1 - clamp(reach - .6)))), a0 = turn + k / ARMS * TAU, wide = TAU / ARMS, N = 48
    c.fillStyle = STRIPES[k % 4]; c.beginPath(); c.moveTo(x, y)
    // Behind the front the arms touch; towards the tip each narrows to a rounded end.
    const edge = (sign: number, q: number) => { const r = R * q / N, thin = r < solid ? 1 : Math.sqrt(Math.max(0, 1 - ((r - solid) / Math.max(1, R - solid)) ** 2)), a = a0 - bend(r) + wide / 2 + sign * (wide / 2 * thin + (thin === 1 ? .004 : 0)); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) }
    for (let q = 1; q <= N; q++) edge(-1, q)
    for (let q = N; q >= 1; q--) edge(1, q)
    c.closePath(); c.fill()
  }
}

/** Drops of paint that fly ahead of the arms. The numbers are fixed, so the opening is the same each time. */
const DROPS = Array.from({ length: 34 }, (_, k) => { const n = (s: number) => { const v = Math.sin(k * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v) }; return { a: n(1) * TAU, far: .35 + n(2) * .75, size: .006 + n(3) ** 2 * .022, at: 1.2 + n(4) * .3, colour: STRIPES[[0, 2, 1, 0, 2][k % 5]] } })

export function draw(c: CanvasRenderingContext2D, W: number, H: number, t: number, face: Path2D) {
  c.clearRect(0, 0, W, H)
  const x = W / 2, y = H * .62, full = Math.hypot(W, H) * .56, w = Math.min(W * .24, H * .13, 130), h = Math.min(H * .41, w * 3.7)
  const up = pop(part(t, .05, .85)), wind = soft(part(t, .8, 1.08)), hit = part(t, 1.08, 1.24), sink = part(t, 1.45, 2.15) ** 1.6, spin = part(t, .5, 1.25)
  // It stands with its point just above the middle, draws back, then drives in.
  const rest = y - w * .25, foot = H + h + w + (rest - (H + h + w)) * up - wind * w * .55 * (1 - hit) + hit * w * .5 + sink * (h + w * 1.4)
  const squash = 1 + .1 * Math.sin(part(t, .3, .72) * Math.PI * 2) * (1 - part(t, .3, .72))
  const reach = out(part(t, 1.2, 2.2)) * 1.75, turn = -t * .7 - .9 * out(part(t, 1.2, 2.5)) // slow enough that no spot sees more than three colours a second
  for (const d of DROPS) { const p = part(t, d.at, d.at + .75); if (p > 0 && p < 1) { const r = full * d.far * out(p) * 1.7, a = d.a - out(p) * .9; c.fillStyle = d.colour; c.beginPath(); c.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, full * d.size * (1 - p * .4), 0, TAU); c.fill() } }
  swirl(c, x, y, full, reach, turn)
  const hole = part(t, 2.12, 2.72), open = part(t, ARRIVE - .05, LONG - .05), disc = soft(hole) * (1 + .12 * Math.sin(hole * Math.PI)) * w * 1.35
  if (t > 1.2 && sink < 1) { // a dark mouth where it goes in
    c.fillStyle = INK; c.beginPath(); c.ellipse(x, y, w * .82 * out(part(t, 1.2, 1.45)), w * .27 * out(part(t, 1.2, 1.45)), 0, 0, TAU); c.fill()
  }
  if (up > 0 && sink < 1) { // like a screw, its stripes hold their place while it winds itself up and down
    c.save(); c.beginPath(); c.rect(0, 0, W, hit > 0 ? y : H); if (hit > 0) c.ellipse(x, y, w * .76, w * .24, 0, 0, Math.PI); c.clip()
    c.translate(x, foot); c.scale(2 - squash, squash); pole(c, 0, 0, w, h, run(t) + (foot - rest) / (w * SET), spin); c.restore()
  }
  if (disc > 0) {
    c.fillStyle = WHITE; c.beginPath(); c.arc(x, y, disc + open ** 2 * full * 1.1, 0, TAU); c.fill()
    const s = disc * 1.25 / 232 * (1 + open * .7), roll = (1 - out(part(t, 2.12, 2.75))) * -1.3
    c.save(); c.globalAlpha = 1 - part(open, .1, .5); c.translate(x, y); c.rotate(roll); c.scale(s, s); c.translate(-128, -128); c.fillStyle = INK; c.fill(face, 'evenodd'); c.restore()
  }
  if (open > 0) { // the middle opens and the page is behind it
    c.globalCompositeOperation = 'destination-out'; const R = soft(open) * full * 1.35, g = c.createRadialGradient(x, y, R * .72, x, y, Math.max(1, R)); g.addColorStop(0, '#000'); g.addColorStop(1, 'transparent')
    c.fillStyle = g; c.beginPath(); c.arc(x, y, Math.max(1, R), 0, TAU); c.fill(); c.globalCompositeOperation = 'source-over'
  }
}
