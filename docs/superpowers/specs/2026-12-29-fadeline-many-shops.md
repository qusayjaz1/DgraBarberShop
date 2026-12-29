# Many shops, wedding barbers, and days a barber sets alone

## Why
The app served one shop. The aim is a place with many shops, solo barbers and wedding barbers, where each has a portal and each barber runs their own days. The research behind it found three things other apps do badly: a fee on clients the barber already had, hours only an owner may change, and time off that ignores people already booked.

## Decisions
- **One app, one saved file per shop.** Approaches weighed: one big file with a shop id on every row (simplest to query, one slip leaks a neighbour's clients), a separate deploy per shop (safest, but no shared finder), and this one: a small directory plus one file and one signing secret per shop.
- **Joining is open, going live is not.** Anyone can ask at `/join` and set up at once; customers see the shop after the admin approves it. The admin cannot open a shop's clients or money.
- **Barbers own their hours by default.** The owner can switch that off for one barber. Time off always works.
- **Nothing is dropped quietly.** A change that hits booked clients answers with their names first and saves only after a choice: keep, hand over, or cancel.
- **Weddings are a request, not a slot.** The groom says when he must be ready and how many come; the shop names price, time, barbers, deposit and trial; the time is taken when the groom says yes.
- **No online payment.** Deposits are recorded when the shop receives them, counted as income that day and taken off the final payment.

## Left out on purpose
One barber in several shops, a price per barber, a map, card payment online, the admin signing in as a shop.

## Checked by
`tests/platform.test.ts`, `tests/find.test.ts`, the schedule and wedding tests, and browser walks of every flow in English, Arabic and Hebrew on desktop and phone.
