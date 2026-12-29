import { createApi } from '../../server/api.ts'
import { MemoryStore } from '../../server/store.ts'
import { api, setToken, useLocalApi } from '../lib/api.ts'
import { DEMO_PIN, sampleDatabase } from './seed.ts'

export async function startDemo() {
  const store = new MemoryStore([['db', JSON.stringify(await sampleDatabase(new Date(), true))]])
  const server = createApi({ store, sms: { on: false, send: async () => false }, inlineImages: true })
  useLocalApi(r => server.fetch(r)); setToken('')
}
export const demoSignIn = async (who: string) => setToken((await api('POST', 'auth/login', { who, pin: DEMO_PIN })).token)
