/** The picture as a JPEG small enough to send. `most` is how long the text of it may get: quality goes first, then size. */
export async function shrink(file: File, max: number, most = 1_500_000): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('image') }), c = document.createElement('canvas')
  for (let size = max; ; size *= .75) {
    const k = Math.min(1, size / Math.max(bitmap.width, bitmap.height))
    c.width = Math.max(1, Math.round(bitmap.width * k)); c.height = Math.max(1, Math.round(bitmap.height * k))
    const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bitmap, 0, 0, c.width, c.height)
    for (const q of [.82, .7, .55]) { const v = c.toDataURL('image/jpeg', q); if (v.length < most || size < 200) return v }
  }
}
/** A picture of a person, for the barber's eyes. */
export const shrinkPerson = (file: File) => shrink(file, 960, 400_000)
