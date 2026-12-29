# Fadeline

Booking, walk-in queue and shop management for a barber shop, in English and Arabic.

## What is in it

**Customers** (no account needed)
- Pick services, a barber and a time, and get a ticket with a code
- Join the walk-in queue from a phone and watch the place in line
- Change, cancel or repeat a booking with the code and phone number
- Waitlist for full days, loyalty card, reviews, calendar links

**Barbers**
- Own chair, bookings, queue, calendar, clients and earnings, behind a PIN
- Start, finish, take payment and tips, no-show, move, cancel, undo
- Notes on what each client likes, and their past visits

**Owner**
- Every chair at once, the whole calendar, all clients
- Revenue, tips and pay per barber, services that sell, busiest hours, CSV
- Services, prices, team, hours, closures, reviews, photos, booking rules, message texts, QR poster

## Run it

```bash
npm install
npm run dev
```

The first start fills `.data/dev.json` with made-up sample data. The PIN for everyone in that sample shop is `123456`. Delete the file to start over, or use `EMPTY=1 npm run dev` (with no file there) for a brand-new shop.

```bash
npm test             # rules and API
npm run build        # production, in dist/
npm run build:demo   # one HTML file that runs entirely in the browser, in dist-demo/
```

## Put it online (Netlify)

Connect the repository. `netlify.toml` has the build settings, and data is stored in Netlify Blobs, so there is no database to set up. Bookings, services and settings from the earlier version of this app are imported on the first visit.

**Open `/staff` right after the first deploy and set the owner PIN.** Until then, whoever opens it first sets it. To close that gap, add a `SETUP_CODE` environment variable before deploying; the page then asks for it.

| Variable | Needed | What for |
| --- | --- | --- |
| `SETUP_CODE` | Recommended | Asked once, when the owner PIN is created |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | No | Sends confirmations and reminders as text messages, and answers calls with a booking link |

Without Twilio nothing is sent automatically. Each message is prepared with a WhatsApp button instead.

Texts that customers trigger go only to the shop's own calling area (970 and 972 count as one), with at most 8 a day to one number and 200 a day in total. Anything above that waits in the message log for you to send.

For the phone line, point the Twilio number's voice webhook at `https://YOUR-SITE/twilio/voice`.

## How it is built

- `shared/` the rules: types, time, free slots, queue, reports
- `server/` the API as one `Request` to `Response` function over a small store interface
- `netlify/functions/` the API on Netlify and a reminder job every 10 minutes
- `src/` the React app: `customer/`, `staff/`, `demo/`
- `tests/` run against the same API with an in-memory store
