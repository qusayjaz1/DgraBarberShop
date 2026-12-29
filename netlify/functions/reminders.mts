import type { Config } from '@netlify/functions'
import { createApi } from '../../server/api.ts'
import { netlifyStore } from '../../server/netlify-store.ts'
import { twilio } from '../../server/notify.ts'

export default () => createApi({ store: netlifyStore(), sms: twilio(process.env) }).tick(process.env.URL ?? '')

export const config: Config = { schedule: '*/10 * * * *' }
