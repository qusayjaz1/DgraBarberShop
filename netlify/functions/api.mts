import type { Config } from '@netlify/functions'
import { createApi } from '../../server/api.ts'
import { netlifyStore } from '../../server/netlify-store.ts'
import { twilio } from '../../server/notify.ts'

export default (req: Request) => createApi({ store: netlifyStore(), sms: twilio(process.env), setupCode: process.env.SETUP_CODE }).fetch(req)

export const config: Config = { path: ['/api/*', '/twilio/*'] }
