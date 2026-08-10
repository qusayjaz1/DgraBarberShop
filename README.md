# BOOK A BARBER — GitHub + Netlify Ready

This edition is designed to be uploaded directly to GitHub and deployed by Netlify.

## What is included
- Customer booking with live available slots
- Service + barber selection
- Change/cancel reservation with phone + booking code
- Admin dashboard (default PIN `1234`)
- Block/close any time during the day, for one barber or all barbers
- Prevent double bookings
- Automatic confirmation message support
- Send one customer a custom message
- Send all booked customers for a date a custom morning/update message
- Optional Twilio SMS and phone "Press 1 to receive booking link" support
- Persistent data using Netlify Blobs — no MySQL and no Maven
- Netlify routing already configured

## Deploy from GitHub
1. Create/open your GitHub repository.
2. Upload **the contents of this folder** to the repository root. Do not upload the ZIP as one file.
3. In Netlify choose **Add new project / Import an existing project** and select the GitHub repo.
4. Netlify reads `netlify.toml`; keep the detected settings and deploy.
5. Open the generated Netlify URL.

## First login
Admin PIN: `1234`

## Real SMS / call automation (optional)
In Netlify Project configuration > Environment variables add:
- `TWILIO_ACCOUNT_SID`
- `TWILIO_AUTH_TOKEN`
- `TWILIO_FROM_NUMBER`

Then in the Admin dashboard set your Booking URL to your final Netlify/custom domain.
For incoming calls, configure your Twilio number voice webhook to:
`https://YOUR-DOMAIN/twilio/voice`

Without Twilio variables the site still works; messages are recorded as simulated instead of actually sent.
