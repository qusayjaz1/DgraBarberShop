# BOOK A BARBER — PRO

GitHub + Netlify ready. No MySQL. No Maven.

## Portals
- Customer Portal
- Barber Portal
- Admin Portal

## Netlify configuration

Set `ADMIN_PIN` in the Netlify environment. On first installation, set `BARBER_ONE_PIN` and `BARBER_TWO_PIN` to enable sign-in for the two starter profiles. Additional barbers receive a PIN from the administrator. For an existing installation, rotate any previously distributed demo PINs before enabling sign-in.

## Features
- Customer booking using real available slots
- Customer reschedule/cancel using phone + booking code
- Separate barber portal
- Barber can add/delete services
- Barber can update phone, WhatsApp, bio and PIN
- Barber can block individual times or full days
- Barber can see and manage only their own bookings
- Admin can see/manage all bookings and all barbers
- Admin can add/delete barbers
- Admin shop settings
- Call buttons using `tel:`
- WhatsApp buttons using `wa.me`
- Message queue for booking confirmation and bulk daily messages
- Responsive phone/web design
- Premium animated barbershop UI
- Netlify Blobs persistence

## Deploy
Upload the CONTENTS of this folder to the ROOT of your GitHub repository.

Expected root:
- `public/`
- `netlify/`
- `netlify.toml`
- `package.json`
- `README.md`

Then connect the GitHub repo to Netlify.

Netlify settings are already in `netlify.toml`:
- Publish: `public`
- Functions: `netlify/functions`

## Important about SMS / WhatsApp automation
The app provides click-to-call and click-to-WhatsApp immediately.

The message queue stores automatic confirmation and bulk messages. To actually send SMS or WhatsApp automatically without pressing a button, connect a provider such as Twilio/WhatsApp Business API in a later step.
