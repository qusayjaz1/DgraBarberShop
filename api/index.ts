import { twilio } from '../server/notify.ts'
import { createPlatform } from '../server/platform.ts'
import { webPush } from '../server/push.ts'
import { vercelStore } from '../server/vercel-store.ts'

// Anybody can open the site, so without a code of your own nobody can become its owner.
const setupCode = process.env.SETUP_CODE || crypto.randomUUID()

export default { fetch: (req: Request) => { const store = vercelStore(process.env.VERCEL_ENV ?? 'development'); return createPlatform({ store, push: webPush(store), sms: twilio(process.env), setupCode }).fetch(req) } }
