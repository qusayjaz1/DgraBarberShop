# Fadeline

Many barber shops in one place: customers find a free chair, wedding barbers answer grooms with a price, and every shop and barber has a desk of their own. English by default, with Arabic and Hebrew one tap away.

## What is in it

**Customers** (no account needed)
- Find a shop by name, barber, cut or town; see who is open, takes walk-ins, does weddings, is nearest or free first
- Ask a wedding barber for a price: date, ready-by time, how many people, at the shop or at home, trial cut
- Point at a numbered haircut, choose how high the fade goes, then a barber and a time
- Book for up to four people at once, one after another in the same chair
- Join the walk-in queue from a phone and watch the place in line
- Move, cancel or repeat a booking with the code and phone number, alone or for the whole group
- Waitlist for full days, loyalty card, reviews, calendar links, products on the shelf

**Barbers**
- Set their own weekly hours, breaks, every-other-week pattern, single days on and off, time off and rest between clients; pause online booking
- When a change touches people already booked: keep them, hand them to a free colleague, or cancel with a message
- Their own page, photos, link with a QR code, and PIN; wedding requests if they do weddings
- Own chair, bookings, queue, calendar, clients and earnings, behind a PIN
- The chosen haircut drawn on every booking
- Start, finish, take payment and tips, sell products, take gift cards, no-show, move, cancel, undo
- Standing appointments every 1 to 8 weeks, and time off over several days
- Notes on what each client likes, past visits, and who has not been back in six weeks

**Owner**
- Hours for the whole shop or any chair, and which barbers may set their own
- Wedding packages, requests, offers and deposits
- Every chair at once, the whole calendar, all clients
- Revenue, tips, pay, expenses and what the shop keeps; takings by cash, card and transfer; busiest hours; CSV
- Haircut wall, products and stock, gift cards, services, prices, team, hours, reviews, photos, message texts
- A poster with a QR code for the mirror, and a waiting-room screen for a TV

**Admin** (`/admin`)
- Approve shops that ask to join (`/join`), or add one and send its owner a one-time code
- Pause and reopen shops, and see what was done. No view into a shop's clients or money

Not in it: online card payment, one barber in several shops, a different price for each barber, a map, opening past midnight.

## Run it

```bash
npm install
npm run dev
```

The first start fills `.data/dev.json` with made-up sample data. The PIN for everyone in the sample shops, and for the admin, is `123456`. Delete the file to start over, or use `EMPTY=1 npm run dev` (with no file there) for a brand-new shop.

```bash
npm test             # rules and API
npm run build        # production, in dist/
npm run build:demo   # one HTML file that runs entirely in the browser, in dist-demo/
```

## Put it online (Netlify)

Connect the repository. `netlify.toml` has the build settings, and data is stored in Netlify Blobs, so there is no database to set up. Bookings, services and settings from the earlier version of this app are imported on the first visit.

**Open `/staff` right after the first deploy and set the owner PIN.** Then open `/admin` and set the admin PIN: it needs the owner of the first shop signed in on that browser, or the setup code. Until then, whoever opens `/staff` first sets the owner PIN. The site takes no bookings before that, because a new shop starts with example barbers: change the team, prices, hours, phone and address under Shop before you share the link. To close that gap, add a `SETUP_CODE` environment variable before deploying; the page then asks for it.

| Variable | Needed | What for |
| --- | --- | --- |
| `SETUP_CODE` | Recommended | Asked when the first owner PIN and the admin PIN are created |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | No | Sends confirmations and reminders as text messages, and answers calls with a booking link |

Without Twilio nothing is sent automatically. Each message is prepared with a WhatsApp button instead.

Addresses: the first shop keeps `/`, `/book` and `/staff` while it is alone. With a second shop open, `/` becomes the list and every shop lives at `/s/its-name`. Old links keep working.

Texts that customers trigger go only to the shop's own calling area (970 and 972 count as one), with at most 8 a day to one number and 200 a day in total. Anything above that waits in the message log for you to send.

For the phone line, point the Twilio number's voice webhook at `https://YOUR-SITE/twilio/voice`.

## How it is built

- `shared/` the rules: types, time, free slots, queue, reports
- `server/` `platform.ts` holds the list of shops and the admin, and hands each request to one shop's own API in `api.ts`. Every shop has its own saved file and its own signing secret
- `netlify/functions/` the API on Netlify and a reminder job every 10 minutes
- `src/` the React app: `platform/` (all shops, admin), `customer/`, `staff/`, `demo/`; texts in `src/lib/`, haircut pictures in `src/pictures/` (drawn by `assets/drawings/`), colours in `src/tokens.css`
- `tests/` run against the same API with an in-memory store
- `docs/brand-guidelines.md` the look and voice; `assets/` the logo and ready-made pictures for Instagram and Facebook
