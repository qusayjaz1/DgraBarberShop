import { twilio } from '../server/notify.ts'
import { createPlatform } from '../server/platform.ts'
import { webPush } from '../server/push.ts'
import { vercelStore } from '../server/vercel-store.ts'

/** Vercel calls this every 10 minutes and shows CRON_SECRET, so nobody else can. */
export default {
  async fetch(req: Request) {
    const secret = process.env.CRON_SECRET
    if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return new Response('Not allowed', { status: 401 })
    const store = vercelStore(process.env.VERCEL_ENV ?? 'development')
    await createPlatform({ store, push: webPush(store), sms: twilio(process.env) }).tick(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`)
    return new Response('ok')
  },
}
