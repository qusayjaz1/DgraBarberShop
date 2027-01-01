# Fadeline

Many barber shops in one place: customers find a free chair, wedding barbers answer grooms with a price, and every shop and barber has a desk of their own. English by default, with Arabic and Hebrew one tap away.

## What is in it

**Customers** (no account needed)
- Find a shop by name, barber, cut or town; see who is open, takes walk-ins, does weddings, is nearest or free first
- Ask a wedding barber for a price: date, ready-by time, how many people, at the shop or at home, trial cut
- Point at a numbered haircut, choose how high the fade goes, then a barber and a time
- Book for up to four people at once, one after another in the same chair
- Join the walk-in queue from a phone and watch the place in line
- Once booked, a barber pole turns one time and the ticket with the code comes out of it
- Move, cancel or repeat a booking with the code and phone number, alone or for the whole group
- Show the barber a picture of the cut, and find the cuts their barber saved, to book the same again
- Pay less in the shop's quiet hours, and see the new price before moving a booking
- Say "I am running late" on the day with one tap, and see when the chair itself runs behind
- Send a friend a link of their own, and get something off the next visit once the friend has been
- See if the shop is open: the barber pole is lit and turns, and it is dark and still when closed
- Waitlist for full days, loyalty card, reviews, calendar links, products on the shelf

- On a phone: tabs at the bottom to tap or slide along, and pages to swipe between

**Barbers**
- Set their own weekly hours, breaks, every-other-week pattern, single days on and off, time off and rest between clients; pause online booking
- When a change touches people already booked: keep them, hand them to a free colleague, or cancel with a message
- Their own page, photos, link with a QR code, and PIN; wedding requests if they do weddings
- Own chair, bookings, queue, calendar, clients and earnings, behind a PIN
- The chosen haircut drawn on every booking
- Drag a booking to another time, barber or day, after which the app asks before it saves
- Drag to pay, so a stray touch never takes money; two taps do the same
- Start, finish, take payment and tips, sell products, sell and take gift cards and prepaid cards, no-show, move, cancel, undo
- Standing appointments every 1 to 8 weeks, and time off over several days
- See the picture a client sent, and save the finished cut for next time
- A before-and-after picture card to post, with the shop's name and a code for booking, made on the phone after the client says yes
- Notes on what each client likes, past visits, and who has not been back in six weeks

**Owner**
- Hours for the whole shop or any chair, and which barbers may set their own
- Wedding packages, requests, offers and deposits
- Every chair at once, the whole calendar, all clients
- Revenue, tips, pay, expenses and what the shop keeps; takings by cash, card and transfer; busiest hours; CSV
- A price and a time of their own for each barber, where it differs from the shop's
- Holidays: several days at once with other hours, for bookings only or walk-ins only; customers see them on the shop page
- Prepaid cards: so many visits for one service at one price, sold at the desk, with the rest given back when needed
- Quiet hours: days and times when a booked visit costs less. There is no way to make busy hours cost more
- Running behind: say how many minutes a chair is late, and the next clients are told. Those without notifications are listed with a ready WhatsApp message
- Closing the day: count the cash and see if it matches what was sold, what is missing or extra, and what stays in the till for the next day. Owner only
- Ramadan hours for the whole month in one go: the dates come from the calendar, and each day has its break round its own iftar
- Open after midnight, until six in the morning at the latest: a visit at 01:00 belongs to the evening before, and clients read the real date
- A goal for the month for each barber, and what it takes a day to get there. The barber sees their own
- A copy of the shop's data as one spreadsheet, for the owner only. The same file brings back what was deleted by mistake: clients, bookings, services, team, products, cuts, packages, cards, sales, expenses and closed days. It only adds what is missing. Settings, pictures and wedding requests are not in it, and a sale that comes back does not change the stock
- What a client gets off for a friend who came
- Haircut wall, products and stock, gift cards, services, prices, team, hours, reviews, photos, message texts
- Links for Google and Instagram, and how many bookings came through each, through the poster, a friend, a picture card and after a reminder
- After a visit: a question about the next cut, one more for people who stay away, and the same request for a Google review to everyone
- A poster with a QR code for the mirror, and a waiting-room screen for a TV

**Admin** (`/admin`)
- Set what a place here costs, by the month or the year (`/plans`), see which shops are on free days, paid or late, and note a payment. Nothing is charged online, and a late shop stays open until the admin pauses it
- Approve shops that ask to join (`/join`), or add one and send its owner a one-time code
- Pause and reopen shops, and see what was done. No view into a shop's clients or money

Not in it: online card payment, one barber in several shops, a map.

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

## Put it online (Vercel)

`vercel.json` has the build settings: the API runs in Frankfurt, and a reminder job runs every 10 minutes (that needs the Pro plan). Data is kept as private files in a Vercel Blob store connected to the project, so there is no database to set up. The real site and the test sites that Vercel makes for other branches use separate folders in it, so a trial never touches real bookings.

1. Create the project from the repository, and connect a **private** Blob store in the same region.
2. Add `SETUP_CODE` and `CRON_SECRET` in the project's settings, then deploy again. Until `SETUP_CODE` is there, nobody can set the owner PIN.
3. Open `/staff`, type the setup code and set the owner PIN. Then open `/admin` and set the admin PIN.

The site takes no bookings before the owner PIN is set, because a new shop starts with example barbers. Change the team, prices, hours, phone and address under Shop before you share the link.

| Variable | Needed | What for |
| --- | --- | --- |
| `SETUP_CODE` | Yes | Asked when the first owner PIN and the admin PIN are created |
| `CRON_SECRET` | Yes | Lets Vercel, and nobody else, start the reminder job |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | No | Sends confirmations and reminders as text messages, and answers calls with a booking link |

Without Twilio no text messages go out. Each message is prepared with a WhatsApp button instead.

A new shop starts with example services, hours and barbers. Until they are replaced, the owner sees a setup guide on Today: contact, hours, prices, team, and the link to share.

A shop can ask for a deposit on online bookings (Shop, Settings). Customers pay the shop directly, with its own link or instructions, and the staff confirm that it arrived. It can be asked of everyone, or only of clients who missed one or more visits. The app never holds money or card details.

Notifications on phones need no account and no setting. Customers turn them on from their booking, the queue, the waitlist or a wedding request, and hear the evening before, shortly before, when they are next, and when the shop changes something. Barbers and the owner turn them on under Today and hear about online bookings, changes, cancellations and wedding requests. Customers can also ask to hear when an earlier chair opens, and are asked about their next cut some weeks after a visit (under Shop, Settings). An iPhone takes them only after the app is added to its Home Screen, and the app shows how. The first run makes a key and keeps it in the store as `push-keys`; without it every phone has to be turned on again.

Addresses: the first shop keeps `/`, `/book` and `/staff` while it is alone. With a second shop open, `/` becomes the list and every shop lives at `/s/its-name`. Old links keep working.

Texts that customers trigger go only to the shop's own calling area (970 and 972 count as one), with at most 8 a day to one number and 200 a day in total. Anything above that waits in the message log for you to send.

For the phone line, point the Twilio number's voice webhook at `https://YOUR-SITE/twilio/voice`.

## How it is built

- `shared/` the rules: types, time, free slots, queue, reports
- `server/` `platform.ts` holds the list of shops and the admin, and hands each request to one shop's own API in `api.ts`. Every shop has its own saved file and its own signing secret
- `api/` the entry points on Vercel: the API and the reminder job; `server/vercel-store.ts` saves the data there
- `src/` the React app: `platform/` (all shops, admin), `customer/`, `staff/`, `demo/`; texts in `src/lib/`, haircut pictures in `src/pictures/` (drawn by `assets/drawings/`), colours in `src/tokens.css`
- `tests/` run against the same API with an in-memory store
- `docs/brand-guidelines.md` the look and voice; `assets/` the logo and ready-made pictures for Instagram and Facebook
