# Fadeline (فيدلاين): barber shop app, rebuilt from scratch

## Intent
One app for three people. The customer books a chair in under a minute from a phone. The barber sees who is
next and what they like, and closes the visit with two taps. The owner runs the shop without a spreadsheet.

The previous version had one admin PIN (1234, printed on the login page), no barber login, a race that could
double-book a chair, bookings in the past, and customer names rendered as raw HTML in the admin panel.

## What each person gets
**Customer**: pick one or more services, a barber or "anyone free", a day and a time; ticket with a code; calendar
file; change or cancel; rebook; waitlist for a full day; join the walk-in queue and watch the position live;
loyalty stamps; leave a review after the visit; English and Arabic (right to left); installable on the phone.

**Barber**: own PIN; today's timeline; start, finish, no-show; checkout with tip and payment method; walk-ins;
queue; block own time; notes and history per client; own earnings.

**Owner**: everything a barber has, for the whole team, plus calendar by barber, clients, money report with CSV,
messages (one or everyone booked that day), services, team, hours, closures, reviews, photos, settings.

## Approaches considered
1. Patch the old page. Cheapest, but the data race and the shared PIN are structural.
2. **Vite + React + TypeScript on the existing Netlify + Netlify Blobs (chosen; moved to Vercel and Vercel Blob before launch).** Same host, same deploy, no
   new account, no database to run.
3. Supabase. Better past roughly 50k bookings or several branches. Not worth a second service for one shop now.

## Rules that matter
- All data sits in one document, written with compare-and-swap (`onlyIfMatch`). Two customers taking the same
  slot: one wins, the other is told and shown fresh times. Old bookings are archived by month.
- Times are shop-local minutes; "now" always comes from the shop time zone, never the visitor's or UTC.
- PINs are 6+ digits, stored as salted PBKDF2 hashes, five wrong tries locks for 15 minutes. No default PIN:
  the first visit to /staff creates the owner PIN. `SETUP_CODE` can guard that step.
- Sessions are signed tokens that die when that person's PIN changes or the barber is deactivated.
- Without Twilio nothing pretends to be sent. Staff get a prefilled WhatsApp link instead.
- Existing data from the old version is imported once; the old copy is left untouched.

## Look
The name is the fade, the line-up and the line of people waiting. The owner can change it in settings.
The identity is the fade itself: an F cut in bars that thin out, headlines
whose weight drops line by line, and one memorable thing: a head seen from the back, drawn in thousands of hair
strokes, that re-cuts itself when you choose low, mid or high. The chosen fade carries into the booking.

- Colour, from the shaving shelf: eucalyptus `#B9DFCB`, bottle `#0F3D2E`, lather `#F5F9F6`, ink `#12211B`,
  pole red `#C81E2B` (live, now, danger only).
- Type: Alexandria for display (100 to 900, Arabic and Latin drawn together), Readex Pro for text.
- Motion answers an action or shows live state. The hero cut is the only thing that plays by itself.

## Not in this version
Online card payments, several branches, product stock.
