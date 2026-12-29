/** Key-value storage with compare-and-swap. `set` succeeds only if nobody wrote since `etag` was read (null = must not exist). */
export interface Store {
  /** Its data was written when it was made, so if it is missing the shop is gone. */
  known?: boolean
  get<T>(key: string): Promise<{ value: T; etag: string } | null>
  set(key: string, value: unknown, etag: string | null): Promise<boolean>
  delete(key: string): Promise<void>
  list(prefix: string): Promise<string[]>
}

export class MemoryStore implements Store {
  private data = new Map<string, { json: string; etag: string }>()
  private n = 0
  onWrite: ((snapshot: [string, string][]) => void) | null = null
  constructor(initial: [string, string][] = []) { for (const [k, json] of initial) this.data.set(k, { json, etag: `e${++this.n}` }) }
  async get<T>(key: string) { const v = this.data.get(key); return v ? { value: JSON.parse(v.json) as T, etag: v.etag } : null }
  async set(key: string, value: unknown, etag: string | null) {
    if ((this.data.get(key)?.etag ?? null) !== etag) return false
    this.data.set(key, { json: JSON.stringify(value), etag: `e${++this.n}` }); this.changed(); return true
  }
  async delete(key: string) { this.data.delete(key); this.changed() }
  async list(prefix: string) { return [...this.data.keys()].filter(k => k.startsWith(prefix)) }
  private changed() { this.onWrite?.([...this.data].map(([k, v]) => [k, v.json])) }
}
