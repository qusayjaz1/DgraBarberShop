import { BlobError, BlobPreconditionFailedError } from '@vercel/blob'
import { describe, expect, test } from 'vitest'
import { createPlatform } from '../server/platform.ts'
import { vercelStore, type Blobs } from '../server/vercel-store.ts'
import { NOW, TOMORROW } from './helpers.ts'

/** Behaves like the real service: checks the tag and writes in one step, says no the way it does, and marks the tag of a file it compressed on the way (seen on the real one). */
function service() {
  const files = new Map<string, { body: string; etag: string }>(), line = { loseNextAnswer: false }
  let n = 0
  const blobs = {
    async get(path: string) { const f = files.get(path); return f ? { statusCode: 200, stream: new Response(f.body).body, blob: { etag: f.body.length > 1000 ? 'W/' + f.etag : f.etag } } : null },
    async put(path: string, body: string, o: { ifMatch?: string; allowOverwrite?: boolean }) {
      for (;;) {
        const f = files.get(path)
        if (o.ifMatch && f?.etag !== o.ifMatch) throw new BlobPreconditionFailedError()
        if (!o.ifMatch && f && !o.allowOverwrite) throw new BlobError('This blob already exists')
        files.set(path, { body, etag: `"${++n}"` })
        if (!line.loseNextAnswer) return {}
        line.loseNextAnswer = false // the library sends it again by itself
      }
    },
    async del(path: string) { files.delete(path) },
    async list({ prefix, cursor }: { prefix: string; cursor?: string }) { // two at a time, to prove every page is read
      const all = [...files.keys()].filter(k => k.startsWith(prefix)).sort(), at = Number(cursor ?? 0)
      return { blobs: all.slice(at, at + 2).map(pathname => ({ pathname })), hasMore: at + 2 < all.length, cursor: String(at + 2) }
    },
  } as unknown as Blobs
  return { blobs, files, line }
}

describe('data on Vercel', () => {
  test('a write lands only on the version that was read', async () => {
    const s = vercelStore('live', service().blobs)
    expect(await s.get('db')).toBeNull()
    expect(await s.set('db', { n: 1 }, null)).toBe(true)
    expect(await s.set('db', { n: 9 }, null)).toBe(false)
    const first = (await s.get<{ n: number }>('db'))!
    expect(first.value).toEqual({ n: 1 })
    expect(await s.set('db', { n: 2 }, first.etag)).toBe(true)
    expect(await s.set('db', { n: 3 }, first.etag)).toBe(false)
    expect((await s.get('db'))!.value).toEqual({ n: 2 })
    await expect(s.set('db', { n: 4 }, '')).rejects.toThrow()
  })
  test('a saved change whose answer was lost counts as saved, but the same words from somebody else do not', async () => {
    const x = service(), s = vercelStore('live', x.blobs)
    x.line.loseNextAnswer = true
    expect(await s.set('rate/a', { n: 1 }, null)).toBe(true)
    const read = (await s.get('rate/a'))!
    x.line.loseNextAnswer = true
    expect(await s.set('rate/a', { n: 2 }, read.etag)).toBe(true)
    expect(await s.set('rate/a', { n: 2 }, read.etag)).toBe(false)
  })
  test('a file that has grown can still be saved', async () => {
    const s = vercelStore('live', service().blobs)
    await s.set('db', 'long '.repeat(500), null)
    expect(await s.set('db', 'longer '.repeat(500), (await s.get('db'))!.etag)).toBe(true)
  })
  test('a test site never sees the real shop, and long lists come back whole', async () => {
    const x = service(), live = vercelStore('live', x.blobs), trial = vercelStore('preview', x.blobs)
    for (const k of ['rate/1', 'rate/2', 'rate/3', 'db']) await live.set(k, {}, null)
    expect(await live.list('rate/')).toEqual(['rate/1', 'rate/2', 'rate/3'])
    expect(await trial.list('')).toEqual([]); expect(await trial.get('db')).toBeNull()
    await live.delete('rate/2')
    expect(await live.list('rate/')).toEqual(['rate/1', 'rate/3'])
  })
  test('eight people want one chair in the same moment: one gets it', async () => {
    const app = createPlatform({ store: vercelStore('live', service().blobs), sms: { on: false, send: async () => false }, now: () => NOW })
    const post = (path: string, body: object, ip: string) => app.fetch(new Request('https://fade.test/api/' + path, { method: 'POST', headers: { 'x-real-ip': ip }, body: JSON.stringify(body) }))
    await post('auth/setup', { pin: '482913' }, '1.1.1.1')
    const answers = await Promise.all(Array.from({ length: 8 }, (_, k) => post('bookings', { name: 'P' + k, phone: '059123456' + k, serviceIds: ['svc1'], barberId: 'b1', date: TOMORROW, start: 600, lang: 'en', note: '' }, '2.2.2.' + k)))
    expect(answers.map(r => r.status).sort()).toEqual([201, 409, 409, 409, 409, 409, 409, 409])
  })
})
