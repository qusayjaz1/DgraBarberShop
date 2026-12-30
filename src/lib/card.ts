/** Draws the before-and-after card. It happens on the device: nothing is sent anywhere. */
export interface CardText { before: string; after: string; shop: string; line: string; scan: string }
export interface CardIn { before: CanvasImageSource & { width: number; height: number } | null; after: CanvasImageSource & { width: number; height: number }; story: boolean; rtl: boolean; text: CardText; /** One unit a square. */ qr: { d: string; n: number } }

const FONT = '"Rubik Variable", Rubik, system-ui, sans-serif'
export async function openPicture(from: File | string) {
  if (typeof from !== 'string') return createImageBitmap(from).catch(() => { throw new Error('image') })
  const x = new Image(); x.src = from
  await x.decode().catch(() => { throw new Error('image') })
  return x
}

export async function drawCard({ before, after, story, rtl, text, qr }: CardIn): Promise<Blob> {
  const w = 1080, h = story ? 1920 : 1350, pad = 48, top = story ? 250 : pad, foot = 236, low = story ? 280 : pad
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d')!, css = getComputedStyle(document.documentElement), colour = (k: string) => css.getPropertyValue('--' + k).trim()
  // The font comes in one file for each script, so it is asked for with the words themselves.
  await Promise.all([800, 600, 400].map(weight => document.fonts.load(`${weight} 40px ${FONT}`, Object.values(text).join(' ')))).catch(() => {})

  const sky = g.createLinearGradient(0, 0, 0, h)
  for (const [at, k] of [[0, 'sky-high'], [.45, 'sky-mid'], [.94, 'sky-dusk'], [1, 'sky-low']] as const) sky.addColorStop(at, colour(k))
  g.fillStyle = sky; g.fillRect(0, 0, w, h)

  const box = { x: pad, y: top, w: w - pad * 2, h: h - top - low - foot - 40 }, pole = 24, half = (box.w - pole - 32) / 2
  const frames = before ? [{ pic: before, label: text.before, x: rtl ? box.x + box.w - half : box.x, w: half }, { pic: after, label: text.after, x: rtl ? box.x : box.x + box.w - half, w: half }] : [{ pic: after, label: '', x: box.x, w: box.w }]
  g.direction = rtl ? 'rtl' : 'ltr'; g.textBaseline = 'middle'
  const start = rtl ? 'right' : 'left'
  for (const f of frames) {
    g.save(); g.beginPath(); g.roundRect(f.x, box.y, f.w, box.h, 36); g.clip()
    // Fills the frame. What is cut off comes from below first, because hair is at the top.
    const k = Math.max(f.w / f.pic.width, box.h / f.pic.height), pw = f.pic.width * k, ph = f.pic.height * k
    g.drawImage(f.pic, f.x + (f.w - pw) / 2, box.y + (box.h - ph) * .35, pw, ph)
    g.restore()
    if (!f.label) continue
    g.font = `600 34px ${FONT}`
    const lw = g.measureText(f.label).width + 48, lx = rtl ? f.x + f.w - 20 - lw : f.x + 20, ly = box.y + box.h - 84
    g.fillStyle = 'rgb(9 10 24 / .84)'; g.beginPath(); g.roundRect(lx, ly, lw, 64, 20); g.fill()
    g.fillStyle = colour('cream'); g.textAlign = 'center'; g.fillText(f.label, lx + lw / 2, ly + 34)
  }
  if (before) { // the pole stands between the two
    const x = w / 2 - pole / 2
    g.save(); g.beginPath(); g.roundRect(x, box.y, pole, box.h, pole / 2); g.clip()
    const stripes = ['pole-cream', 'pole-red', 'pole-cream', 'pole-blue']
    for (let y = box.y - 60, n = 0; y < box.y + box.h + 60; y += 30, n++) { g.fillStyle = colour(stripes[n % 4]); g.beginPath(); g.moveTo(x, y + 26); g.lineTo(x + pole, y); g.lineTo(x + pole, y + 31); g.lineTo(x, y + 57); g.fill() }
    g.restore()
  }

  const fy = h - low - foot, side = foot, qx = rtl ? pad : w - pad - side
  g.fillStyle = colour('white'); g.beginPath(); g.roundRect(qx, fy, side, side, 24); g.fill()
  g.save(); const cell = Math.floor((side - 40) / qr.n), inset = (side - cell * qr.n) / 2
  g.translate(qx + inset, fy + inset); g.scale(cell, cell); g.fillStyle = colour('ink'); g.fill(new Path2D(qr.d)); g.restore()

  const tx = rtl ? w - pad : pad, room = w - pad * 2 - side - 40
  const say = (s: string, y: number, weight: number, size: number, k: string) => { do g.font = `${weight} ${size}px ${FONT}`; while (g.measureText(s).width > room && (size -= 2) > 22); g.fillStyle = colour(k); g.textAlign = start; g.fillText(s, tx, y, room) }
  say(text.shop, fy + 66, 800, 76, 'cream')
  if (text.line) say(text.line, fy + 142, 400, 36, 'mist')
  say(text.scan, fy + (text.line ? 200 : 146), 600, 36, 'yellow')
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('image')), 'image/jpeg', .92))
}
