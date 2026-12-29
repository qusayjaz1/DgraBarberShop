# Fadeline brand guide

The look and voice of the app, its posters and its posts. Colours and sizes live in `src/tokens.css`; a test keeps the two in step.

## Quick Reference

| Element | Value |
| --- | --- |
| Primary Color | #1a1c2e |
| Secondary Color | #ffc531 |
| Accent Color | #d93a22 |
| Primary Font | Rubik |
| Voice | Plain, quick, warm |

**The idea.** Every barbershop has a numbered haircut poster. You point, the barber nods. Fadeline is that poster behind glass: the haircuts are panes in the barber's mirror, and a barber pole stands behind everything, up in the clouds.

## 1. Colour

### Primary Colors

| Name | Hex | Use |
| --- | --- | --- |
| Ink | #1a1c2e | Text, buttons, chosen things |
| Ink 2 | #2d304a | Buttons under the pointer |

### Secondary Colors

| Name | Hex | Use |
| --- | --- | --- |
| Wax yellow | #ffc531 | The brand colour: the mark on ink, booking code, the chosen tab on phones |
| Towel sky | #a9d3f5 | Tiles, the queue, booked chairs |
| Balm pink | #f4a7b0 | Tiles, gift cards |
| Mint | #7fc8a9 | Tiles, finished chairs |

### Accent Colors

| Name | Hex | Use |
| --- | --- | --- |
| Pole red | #d93a22 | The pole, the "now" line, and "your turn" |
| Pole blue | #5fa8e6 | The pole only |
| Pole red dark | #7a1608 | Errors and buttons that cannot be undone |

### Neutrals

| Name | Hex | Use |
| --- | --- | --- |
| White | #ffffff | The glass, fields |
| Wall | #c6dff3 | Pictures and posters only |
| Sky high, mid, low | #8d8cd6, #f4a3b5, #ffd2a1 | The sunset behind everything: lavender, rose, peach |
| Far | #8072c0 | The face from the logo when it hangs in the sky |
| Grey 3 | #dcdfe6 | Quiet text on ink |
| Grey 6 | #3b3d52 | Second-rank text |

### Glass

| Token | What it is | Use |
| --- | --- | --- |
| `--glass` | White, 68% | Customer pages, the staff side bar, sign-in |
| `--glass-thick` | White, 78% | Staff pages, sheets, bars, the TV: anywhere with numbers or a lot of text |
| `--glass-sky` | Sky, 80% | The queue |
| `--glass-dark` | Ink, 84% | Find us, the footer, messages |

- Glass needs something true behind it. That is a sunset with the pole, the face from the logo, scissors and a comb hanging in it, a little out of focus, and clear soft clouds passing in front of them. No colour blobs, no glow.
- The clouds are drawn by `assets/clouds.py`, the face, scissors and comb by `assets/behind.mjs`; both write to `src/sky/`. Keep the clouds crisp: the glass does the blurring.
- Only a large headline (48px or more, in ink) may stand straight on the sky. Everything smaller goes on glass.
- One sheet blurs. What sits on it is a lighter or tinted fill, never a second blur.
- Every sheet has a lit top edge (`--rim`) and one soft highlight from the top corner (`--sheen`).
- Where the browser cannot blur, or the person asks for less transparency or more contrast, the sheets turn solid.

### Contrast, measured

The lowest figure with any brand colour behind the glass, held by `tests/brand.test.ts`.

| Text | On | Lowest | With |
| --- | --- | --- | --- |
| Ink | light glass | 10.4 | red behind |
| Ink | sky glass | 9.1 | red behind |
| Grey 6 | light glass | 6.6 | red behind |
| Pole red dark | light glass | 4.8 | red behind |
| White | dark glass | 10.2 | white behind |
| Wax yellow | dark glass | 6.4 | white behind |
| Ink | yellow, sky, pink, mint | 8.6 | |
| White | pole red | 4.6 | keep it 16px or larger |
Do not put white text on yellow, sky, pink or mint.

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
| `public/icon.svg` | App icon: ink mark on the frosted pole. `assets/logo/make-icon.mjs` draws it and its sizes |

- Clear space: the height of the mark's beard on every side.
- Smallest: word 80px wide, mark 16px high.
- Ink on light glass, white, yellow, sky, pink or mint. White on dark glass, ink or red. Nothing else.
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

- **Heads** (`src/heads.ts`): flat shapes on a pane of colour, front view, no outline and no gradient except the fade itself; the glass lies over them. Eyes shut at rest, open when someone points, a smile when chosen.
- **Photos**: real cuts from this shop, front light, plain wall. Ask the client first.
- **Icons**: Lucide, one stroke width, always beside a word unless the meaning is universal.

**The shop window.** In the list, every shop is a window: a small pole, then three faces from its team on pink, yellow and mint or sky. The pole turns while the shop is open and stands still and grey when it is closed. Fadeline is the name of the place; inside a shop, the shop's own name takes the logo's spot.

## 6. Shape and movement

| Thing | Rule |
| --- | --- |
| Sheets of glass | 28px corners (24px on phones), 12px apart (8px on phones) |
| Haircut panes, pictures | 18 to 20px corners, one hard highlight across the pane |
| Buttons, inputs | 14px corners, 48px high, solid when chosen |
| Page load | The steam clears from the mirror, once |
| Scrolling, or a booking step | The pole turns a little |
| Feedback | 0.14s for a press, 0.28s for something opening |
| A page opening | Its sheets rise one after the other, 0.6s, with a small spring |
| Opening the site, once per visit, customers only | The page is under a barber's cape of night-blue satin (`#0b0d18` in the folds). The lamp comes on, the face from the logo gleams in gold thread, and the cape is whipped off with its red lining and striped hem flying. It is pulled the way the page reads: to the right in English, to the left in Arabic and Hebrew. Under three seconds, and a tap or a key skips it. No spot on the screen may change between light and dark more than three times a second, because faster flicker can hurt people with photosensitive epilepsy |

The clouds drift and the things behind them sway. Nothing else keeps moving. Customers can stop both with the button at the foot of every page, and they stand still on the desks, which stay open all day. With "reduce motion" on, there is no opening and nothing moves.

## 7. Posts and posters

Ready-made pictures are in `assets/banners/launch/`; `node assets/banners/launch/make.mjs` draws them again. One headline, one button, the pole and a few panes.
Keep words out of the top and bottom 250px of a story, where the phone draws its own controls.
