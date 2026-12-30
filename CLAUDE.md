# Fadeline

Many barber shops in one app: a finder, booking, walk-in queue, wedding requests, a desk for each shop and barber, and an admin. `README.md` says what is in it and where things live.

- **Check a change:** `npm test`, `npm run typecheck`, `npm run build`. Rules in `shared/` and `server/` get a failing test first.
- **Texts:** English, Arabic and Hebrew together. English and Arabic go in `src/lib/words.ts`, Hebrew in `src/lib/he.ts`, wording that follows a number in `src/lib/counts.ts`. A test fails when one is missing. English is the default.
- **Names the owner types** (services, cuts, products, shop) have three fields: `name`, `nameAr`, `nameHe`. Show them with `say()` from `shared/lang.ts`, which falls back to English.
- **Right to left:** use `inline-start` and `inline-end`, never left and right. Wrap people's names in `<bdi>`. Phone numbers and codes stay `dir="ltr"`. Only arrows flip (`.flip`).
- **Look:** `docs/brand-guidelines.md`. Colours come from `src/tokens.css`; screens use its second and third layer. Only a whole sheet of glass blurs; what sits on it is a plain fill. Never fade a parent of a glass sheet (`opacity`, `filter`): the frost inside it stops working.
- **Pictures:** heads and products are files in `src/pictures/`, drawn by `assets/drawings/`; show them with `CutPic` and `ProductPic`, and take the wall behind a head from `tileOf()`. The sample barbers in `src/demo/team/` are imported from `src/demo/` only.
- **Dark everywhere:** text is cream (`--text`). On a light fill (yellow, `--chosen`) use `--on-light` or `--on-chosen`, or add the class to the list at the top of `src/styles.css`.
- **Sky and opening:** `src/scene.tsx`, and `src/cape.ts` moves the cape of the opening as real cloth (it runs forward only; it cannot jump to a moment). Move the sky with `transform` only, keep it still on the desks, and leave the stop button and "reduce motion" working. Never make the pole's stripes, the cape or its lamp faster or brighter without the check: flicker is dangerous. `node --no-warnings assets/flash-check.cjs` must say safe for every screen.
- **Money:** whole numbers in the shop's currency. A gift card is income on the day it is sold, not when it is used. A deposit asked for online (`due`) is not money until the staff record it (`deposit`): a customer saying it is paid only asks them to check. A prepaid card is a gift card with `pass`: one visit is worth `visitWorth()`, and money given back goes in `refunds`, never into the day it was sold.
- **Saved data:** a new field needs a default in `upgrade()` in `server/db.ts`, so an existing shop opens unchanged.
- **Online:** Vercel, `vercel.json` and `api/`. Data is in a private Blob store through `server/vercel-store.ts`; keep its rule that a write lands only on the version that was read, or two people get one chair.
- **Shops:** each one is its own `Database` under its own store key, with its own tokens. `server/platform.ts` alone knows there are several; `server/api.ts` never reads another shop. Link inside a shop with `Link` or `href()` from `src/lib/router.ts`, never a typed path.
- **Working time:** ask `dayFor()` in `shared/slots.ts`, never `hours` alone. Every change that can take time away goes through `useAsk()`, so people already booked are never lost.
- **Price and time of a service:** ask `asDone(service, barber)` in `shared/prices.ts`, or `priceRange()` while nobody is chosen, never `service.price` alone. A booking keeps what was agreed. "Anyone" is the lowest price that is free, and nobody pays more than they were shown (`price` in `POST bookings`).
- **Special days:** `only` on a shop's date makes it bookings only or walk-ins only. It limits what customers can do, never the desk.
- **Setup guide:** `server/guide.ts` reads what is missing from the shop's own data, so never keep a separate "done" for something the data can answer. `checked` holds only what the owner confirmed as it was.
- **Private things:** a barber sees only their own clients and never what a client spent. Anything customers receive goes through the public view functions in `server/api.ts`.
- **Pictures of people:** the cut a customer wants and the cuts a barber saves are under `pic/` in the store and reach only that customer, that chair and the owner. Never put one under `img/`, which is public. Change them through `swapPicture()` in `server/api.ts`, which also deletes what it replaces.
- **Google reviews:** the same request to every client after a visit. Never let it depend on the stars given here, and never tie a reward to it: Google forbids both.
- **Links that count:** `?from=google`, `instagram` or `poster` (`shared/via.ts`). Only the owner sees the counts.
- **Notifications:** `server/push.ts` sends them, `src/bell.tsx` offers them, `public/sw.js` shows them. A phone is tied to a booking, a place in line, a waitlist entry or a wedding request it knows the code of, never to a phone number: anyone can type a number. What reached a phone is not sent as a text too. `push-keys` in the store must stay as it is, or every phone has to be turned on again.
- **Sample data** (`src/demo/`) and its PIN must never reach the production build.
- **Dragging:** the rules are in `src/lib/drag.ts`. Everything that can be dragged also works with taps and a keyboard. A payment button is `SlidePay`, never a plain button.
- **Plans:** what a shop pays for being here is in `shared/plans.ts` and the directory, never in the shop's own data. No price is public until the admin has saved one, and a late shop is never closed by itself.
