import { shopKey } from './router.ts'

type Handler = (req: Request) => Promise<Response>
let local: Handler | null = null
/** The demo runs the same API inside the page instead of over the network. */
export const useLocalApi = (h: Handler) => { local = h }

/** One person can be signed in to several shops, and as the admin, each with a token of its own. */
const read = (k: string) => { try { return localStorage.getItem(k) ?? '' } catch { return '' } }, seen: Record<string, string> = {}
const get = (k: string) => seen[k] ??= read(k)
const put = (k: string, v: string) => { seen[k] = v; try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k) } catch { /* private mode */ } }
const staff = (shop: string) => 'staffToken' + (shop ? ':' + shop : '')
export const getToken = (shop = shopKey()) => get(staff(shop))
export const setToken = (v: string, shop = shopKey()) => put(staff(shop), v)
export const getAdmin = () => get('adminToken')
export const setAdmin = (v: string) => put('adminToken', v)

/** Resolves to the JSON body, or throws an Error whose message is a short code that i18n knows. Paths belong to the shop being looked at, or the one named. */
export async function api<T = any>(method: string, path: string, body?: unknown, shop = shopKey()): Promise<T> {
  const wide = path.startsWith('platform/'), token = !wide ? getToken(shop) : path === 'platform/admin/setup' ? getToken('') : getAdmin()
  const req = new Request(new URL('/api/' + (wide || !shop ? '' : `s/${shop}/`) + path, local ? 'https://demo.local' : location.origin), {
    method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body),
  })
  let res: Response
  try { res = await (local ? local(req) : fetch(req)) } catch { throw new Error('network') }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(data?.error ?? 'server')
  return data as T
}
