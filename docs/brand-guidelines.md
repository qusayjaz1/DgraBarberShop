# Fadeline brand guide

The look and voice of the app, its posters and its posts. Colours and sizes live in `src/tokens.css`; a test keeps the two in step.

## Quick Reference

| Element | Value |
| --- | --- |
| Primary Color | #14162f |
| Secondary Color | #ffc531 |
| Accent Color | #d93a22 |
| Primary Font | Rubik |
| Voice | Plain, quick, warm |

**The idea.** Every barbershop has a numbered haircut poster. You point, the barber nods. Fadeline is that poster in the evening, when the shop lights are on: heads under a lamp, a lit barber pole outside, and smoked glass between you and the sky.

## 1. Colour

### Primary Colors

| Name | Hex | Use |
| --- | --- | --- |
| Night | #14162f | The glass, and what stands under it |
| Night 2 | #1d2042 | Solid grounds inside a sheet |
| Wax yellow | #ffc531 | The brand colour: buttons, the mark, the chosen tab on phones |
| Cream | #fff6ea | Text |
| Towel cream | #fff0d6 | Whatever is chosen, with ink text on it |
| Ink | #1a1c2e | Text on yellow and cream |

### Studio colours

A haircut stands in front of a painted wall with a lamp on it. The walls: teal #1d4654, wine #5e1f2d, brass #8a6224, bottle green #24483d, navy #2b3164, plum #4b2a55. A shop window takes one of them and keeps it.

### Accent Colors

| Name | Hex | Use |
| --- | --- | --- |
| Pole red | #d93a22 | The "now" line and "your turn" |
| Pole red dark | #a32614 | Buttons that cannot be undone |
| Blush | #ffc2b6 | Errors, as text |
| Pole blue | #5fa8e6 | Small bars in lists |
| Booked blue | #2d5c8c | Booked chairs |

### The evening

| Name | Hex |
| --- | --- |
| Sky, top to bottom | #0f1230, #2a2152, #6b3a63, #c8694f |
| Horizon | #f0a066 |
| Lit edge of a cloud | #ffb280 |
| The pole: red, cream, blue | #c92f1c, #f7e6cc, #3a7fcb |
| Mist (second-rank text) | #dcd9ea |

### Glass

| Token | What it is | Use |
| --- | --- | --- |
| `--glass` | Night, 78% | Customer pages, the staff side bar, sign-in |
| `--glass-thick` | Night, 86% | Staff pages, sheets, bars, the TV: anywhere with numbers or a lot of text |
| `--glass-sky` | Deep blue, 80% | The queue |
| `--glass-dark` | Near black, 84% | Find us, the footer, messages |

- Glass needs something true behind it. That is the evening sky with a lit barber pole, the face from the logo in brass, scissors and a tortoiseshell comb, and clear clouds passing in front of them, warm from below and moonlit from above. No colour blobs.
- The clouds are drawn by `assets/clouds.py`, the things in the sky and on the shelf by `assets/drawings/things.py`. Keep all of them crisp: the glass does the blurring.
- Only a large headline (40px or more, in cream, with its soft shadow) may stand straight on the sky. Everything smaller goes on glass or on a dark label.
- One sheet blurs. What sits on it is a plain fill, never a second blur.
- Every sheet has a warm lit top edge (`--rim`) and one soft highlight from the top corner (`--sheen`).
- Where the browser cannot blur, or the person asks for less transparency or more contrast, the sheets turn solid.

### Contrast, measured

The lowest figure with the brightest thing (white) behind the glass. `tests/brand.test.ts` holds every pair at 4.5 or more over every colour of the scene.

| Text | On | Lowest |
| --- | --- | --- |
| Cream | glass | 8.5 |
| Cream | queue glass | 6.9 |
| Mist | glass | 6.6 |
| Blush | glass | 5.9 |
| Wax yellow | glass | 5.8 |
| Ink | wax yellow | 10.6 |
| Cream | the studio walls | 5.1 |
| Cream | pole red dark | 6.9 |

Do not put cream text on yellow or cream, and keep small text off pole red.

## 2. Type

One family, **Rubik** (300 to 900), because it draws Latin, Arabic and Hebrew with the same hand.

| Role | Size | Weight |
| --- | --- | --- |
| Poster headline | 40 to 112px | 900 |
| Section title | 28 to 40px | 800 |
| Item title | 18 to 24px | 700 |
| Body | 16px | 400 |
| Small | 13 to 14px | 400 or 500 |

- Sentence case. No all-caps labels, no italic.
- Tighten letters only in large Latin headlines. Never space or tighten Arabic or Hebrew.
- Figures are Western digits (0 to 9) in all three languages.

## 3. Logo

The name loses weight letter by letter, from black to light: a fade. The mark is a head whose sides thin out in steps.

| File | Use |
| --- | --- |
| `assets/logo/fadeline-word.svg` | Headers, posters |
| `assets/logo/fadeline-mark.svg` | Square and small spaces |
| `public/icon.svg` | App icon: yellow mark on the pole at night. `assets/logo/make-icon.mjs` draws it and its sizes |

- Clear space: the height of the mark's beard on every side.
- Smallest: word 80px wide, mark 16px high.
- Cream on dark glass, night or a studio colour. Ink on yellow or cream. Nothing else.
- The logo stays flat and solid, also on glass. Do not stretch, outline, tilt, shade or frost it, or set the word in one weight.
- In Arabic and Hebrew the name is written فيدلاين and פיידליין in Rubik 800, without the fade: joined letters should not change weight.

## 4. Voice

Say it the way a barber says it across the chair.

| We are | We are not |
| --- | --- |
| Plain: "Pick a time" | Official: "Select your preferred slot" |
| Quick: "2 waiting, about 15 min" | Vague: "High demand right now" |
| Warm: "See you at 14:30" | Loud: "Awesome! You're all set!!" |

- Name the action on the button, and use the same word afterwards: "Cancel booking", then "Booking cancelled".
- An error says what happened and what to do next. It does not apologise.
- No exclamation marks. No "seamless", "ultimate" or "next-level".
- Do not publish numbers, reviews or customer names that are not real.

### Three languages

English is written first and is the default. Arabic and Hebrew are written by meaning, not word by word, and address people in a neutral way.
Pages mirror from right to left; phone numbers, codes and clocks do not. Messages go out in the language the customer booked in.

## 5. Pictures

- **Heads** (`src/pictures/`, drawn in 3D by `assets/drawings/`): one friendly head under one warm lamp, turned a little to the side, with real strands of hair, because the hair is what people choose. A fade is the same hair cut shorter towards the ear, and each fade height has its own picture. The first page shows one head large, on the stage (`@2`), with the others beside it. It leans in when someone points at it.
- **Photos**: real cuts from this shop, front light, plain wall. Ask the client first.
- **Icons**: Lucide, one stroke width, always beside a word unless the meaning is universal.

**The shop window.** In the list, every shop is a window in the evening: a small pole, then three of its team against one studio colour, under a warm lamp. While the shop is open the lamp is on and the pole turns; when it is closed the window is dark. Fadeline is the name of the place; inside a shop, the shop's own name takes the logo's spot.

## 6. Shape and movement

| Thing | Rule |
| --- | --- |
| Sheets of glass | 28px corners (24px on phones), 12px apart (8px on phones) |
| Haircut panes, pictures | 18 to 20px corners, one faint highlight across the pane |
| Buttons, inputs | 14px corners, 48px high, solid when chosen |
| Page load | The steam clears from the mirror, once |
| Always, on customer pages | The pole turns, one turn in nine seconds. A striped cylinder moves inside a glass tube while the light on the glass stays. It stops with the clouds, stands still on the desks and with "reduce motion" |
| Scrolling, or a booking step | The pole turns a little further |
| Feedback | 0.14s for a press, 0.28s for something opening |
| Just booked | The pole lies over the ticket, turns once in two to three seconds and lets the ticket out, the code first. One time only, and never with the clouds stopped or "reduce motion" |
| A page opening | Its sheets rise one after the other, 0.6s, with a small spring |
| Opening the site, once per visit, customers only | The page is under a barber's cape of night-blue satin (`#0b0d18` in the folds). The lamp comes on, the face from the logo gleams in gold thread, and the cape is whipped off with its red lining and striped hem flying. It is pulled the way the page reads: to the right in English, to the left in Arabic and Hebrew. Under three seconds, and a tap or a key skips it. No spot on the screen may change between light and dark more than three times a second, because faster flicker can hurt people with photosensitive epilepsy |

The clouds drift and the things behind them sway. Nothing else keeps moving. Customers can stop both with the button at the foot of every page, and they stand still on the desks, which stay open all day. With "reduce motion" on, there is no opening and nothing moves.

## 7. Posts and posters

Ready-made pictures are in `assets/banners/launch/`; `node assets/banners/launch/make.mjs` draws them again. One headline, one button, the pole and a few panes.
Keep words out of the top and bottom 250px of a story, where the phone draws its own controls.
