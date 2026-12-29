type Handler = (req: Request) => Promise<Response>
let local: Handler | null = null
/** The demo runs the same API inside the page instead of over the network. */
export const useLocalApi = (h: Handler) => { local = h }

const KEY = 'staffToken'
let token = ''
try { token = localStorage.getItem(KEY) ?? '' } catch { /* private mode */ }
export const getToken = () => token
export function setToken(v: string) { token = v; try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY) } catch { /* private mode */ } }

/** Resolves to the JSON body, or throws an Error whose message is a short code that i18n knows. */
export async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const req = new Request(new URL('/api/' + path, local ? 'https://demo.local' : location.origin), {
    method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body),
  })
  let res: Response
  try { res = await (local ? local(req) : fetch(req)) } catch { throw new Error('network') }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(data?.error ?? 'server')
  return data as T
}
