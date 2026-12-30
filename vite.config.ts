import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

/** `npm run dev` runs the real API in-process, on a file in .data/, filled with sample data the first time. */
function localApi(): Plugin {
  return {
    name: 'local-api',
    async configureServer(server) {
      const load = <T,>(p: string) => server.ssrLoadModule(p) as Promise<T>
      const { createPlatform } = await load<typeof import('./server/platform.ts')>('/server/platform.ts')
      const { MemoryStore } = await load<typeof import('./server/store.ts')>('/server/store.ts')
      const { webPush } = await load<typeof import('./server/push.ts')>('/server/push.ts')
      const { sampleStore } = await load<typeof import('./src/demo/seed.ts')>('/src/demo/seed.ts')
      const file = process.env.DATA_FILE ?? '.data/dev.json'
      const store = new MemoryStore(existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : process.env.EMPTY ? [] : await sampleStore(new Date()))
      store.onWrite = snapshot => { mkdirSync('.data', { recursive: true }); writeFileSync(file, JSON.stringify(snapshot)) }
      const api = createPlatform({ store, push: webPush(store), sms: { on: false, send: async () => false } })
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next()
        const chunks: Buffer[] = []
        for await (const c of req) chunks.push(c as Buffer)
        const r = await api.fetch(new Request('http://localhost' + req.url, { method: req.method, headers: req.headers as Record<string, string>, body: chunks.length ? Buffer.concat(chunks) : undefined }))
        res.statusCode = r.status; r.headers.forEach((v, k) => res.setHeader(k, v)); res.end(Buffer.from(await r.arrayBuffer()))
      })
    },
  }
}

/** The demo is one page: no icon files, and a description for search. */
const demoPage: Plugin = {
  name: 'demo-page',
  transformIndexHtml: html => html.replace(/<link rel="(icon|apple-touch-icon|manifest)"[^>]*>\n?/g, '').replace('</title>', `</title>
<meta name="claude:search" content="Clickable demo of Fadeline, an app for many barber shops with made-up sample data, in English, Arabic and Hebrew. Switch between customer, barber, owner and admin at the top. Customers find a shop by free chair, town or price, ask wedding barbers for a price, point at a numbered haircut, book for up to four people, join the walk-in queue and change a booking. Barbers set their own days, hours and page. Staff run chairs, calendar, clients, checkout, products and gift cards, revenue and expenses, messages, a waiting-room screen and shop settings.">`),
}

export default defineConfig(({ mode }) => mode === 'demo'
  ? { define: { __DEMO__: 'true' }, plugins: [react(), demoPage, viteSingleFile()], publicDir: false, build: { outDir: 'dist-demo', assetsInlineLimit: 1e8 } }
  : { define: { __DEMO__: 'false' }, plugins: [react(), localApi()], test: { environment: 'node' } } as any)
