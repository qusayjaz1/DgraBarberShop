import { getStore } from '@netlify/blobs'
import type { Store } from './store.ts'

export function netlifyStore(): Store {
  const main = getStore({ name: 'barbershop', consistency: 'strong' })
  return {
    async get<T>(key: string) {
      if (key === 'legacy') { // where the first version of the app kept everything; read once, never written
        const old = await getStore({ name: 'book-a-barber', consistency: 'strong' }).get('database', { type: 'json' })
        return old ? { value: old as T, etag: '' } : null
      }
      const r = await main.getWithMetadata(key, { type: 'json' })
      return r ? { value: r.data as T, etag: r.etag ?? '' } : null
    },
    async set(key, value, etag) {
      const r = await main.setJSON(key, value, etag === null ? { onlyIfNew: true } : { onlyIfMatch: etag })
      return r.modified
    },
    async delete(key) { await main.delete(key) },
    async list(prefix) { return (await main.list({ prefix })).blobs.map(b => b.key) },
  }
}
