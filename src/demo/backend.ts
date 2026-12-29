import { createPlatform } from '../../server/platform.ts'
import { MemoryStore } from '../../server/store.ts'
import { api, setAdmin, setToken, useLocalApi } from '../lib/api.ts'
import { DEMO_PIN, sampleStore } from './seed.ts'

export async function startDemo() {
  const store = new MemoryStore(await sampleStore(new Date(), true))
  const server = createPlatform({ store, sms: { on: false, send: async () => false }, inlineImages: true })
  useLocalApi(r => server.fetch(r)); setToken('', ''); setAdmin('')
}
export const demoSignIn = async (who: string) => setToken((await api('POST', 'auth/login', { who, pin: DEMO_PIN }, '')).token, '')
export const demoAdmin = async () => { setAdmin((await api('POST', 'platform/admin/login', { pin: DEMO_PIN })).token); dispatchEvent(new Event('demo-admin')) }
