import { BlobError, BlobNotFoundError, BlobPreconditionFailedError, del, get, list, put } from '@vercel/blob'
import type { Store } from './store.ts'

export type Blobs = { get: typeof get; put: typeof put; del: typeof del; list: typeof list }
/** What a file holds: the data, and which write put it there. */
type Kept = { by: string; value: unknown }

/** Private files on Vercel Blob. Each kind of site (`production`, `preview`) has its own folder, so a trial never touches the real shops. */
export function vercelStore(folder: string, blobs: Blobs = { get, put, del, list }): Store {
  const at = folder + '/'
  const read = async (key: string) => {
    // A larger file arrives compressed and its tag starts with W/, which a write would not accept.
    const r = await blobs.get(at + key, { access: 'private', useCache: false })
    return r?.statusCode === 200 ? { kept: await new Response(r.stream).json() as Kept, etag: r.blob.etag.replace(/^W\//, '') } : null
  }
  return {
    async get<T>(key: string) { const r = await read(key); return r ? { value: r.kept.value as T, etag: r.etag } : null },
    async set(key, value, etag) {
      if (etag === '') throw new Error(`No version tag for ${key}`) // an empty tag would write over somebody else's booking without asking
      const by = crypto.randomUUID()
      try {
        await blobs.put(at + key, JSON.stringify({ by, value } satisfies Kept), { access: 'private', contentType: 'application/json', ...(etag === null ? { allowOverwrite: false } : { allowOverwrite: true, ifMatch: etag }) })
        return true
      } catch (e) {
        if (etag !== null && e instanceof BlobNotFoundError) return false
        if (!(etag === null ? e instanceof BlobError : e instanceof BlobPreconditionFailedError)) throw e
        // Refused. The library repeats a write whose answer got lost, so the one that got there first may be ours.
        const now = await read(key)
        if (!now && etag === null) throw e
        return now?.kept.by === by
      }
    },
    async delete(key) { await blobs.del(at + key) },
    async list(prefix) {
      const keys: string[] = []
      for (let cursor: string | undefined, more = true; more;) { const r = await blobs.list({ prefix: at + prefix, cursor }); keys.push(...r.blobs.map(b => b.pathname.slice(at.length))); more = r.hasMore; cursor = r.cursor }
      return keys
    },
  }
}
