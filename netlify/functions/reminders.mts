import type { Config } from '@netlify/functions'
import { createPlatform } from '../../server/platform.ts'
import { netlifyStore } from '../../server/netlify-store.ts'
import { twilio } from '../../server/notify.ts'

export default () => createPlatform({ store: netlifyStore(), sms: twilio(process.env) }).tick(process.env.URL ?? '')

export const config: Config = { schedule: '*/10 * * * *' }
