# Fadeline

Booking, walk-in queue and till for a barber shop. English by default, with Arabic and Hebrew one tap away.

## What is in it

**Customers** (no account needed)
- Point at a numbered haircut, choose how high the fade goes, then a barber and a time
- Book for up to four people at once, one after another in the same chair
- Join the walk-in queue from a phone and watch the place in line
- Move, cancel or repeat a booking with the code and phone number, alone or for the whole group
- Waitlist for full days, loyalty card, reviews, calendar links, products on the shelf

**Barbers**
- Own chair, bookings, queue, calendar, clients and earnings, behind a PIN
- The chosen haircut drawn on every booking
- Start, finish, take payment and tips, sell products, take gift cards, no-show, move, cancel, undo
- Standing appointments every 1 to 8 weeks, and time off over several days
- Notes on what each client likes, past visits, and who has not been back in six weeks

**Owner**
- Every chair at once, the whole calendar, all clients
- Revenue, tips, pay, expenses and what the shop keeps; takings by cash, card and transfer; busiest hours; CSV
- Haircut wall, products and stock, gift cards, services, prices, team, hours, reviews, photos, message texts
- A poster with a QR code for the mirror, and a waiting-room screen for a TV

Not in it: online card payment, several branches, opening past midnight.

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
- `src/` the React app: `customer/`, `staff/`, `demo/`; texts in `src/lib/`, drawings in `src/heads.ts`, colours in `src/tokens.css`
- `tests/` run against the same API with an in-memory store
- `docs/brand-guidelines.md` the look and voice; `assets/` the logo and ready-made pictures for Instagram and Facebook
