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

**The idea.** Every barbershop has a numbered haircut poster. You point, the barber nods. Fadeline is that poster, and it takes the booking.

## 1. Colour

### Primary Colors

| Name | Hex | Use |
| --- | --- | --- |
| Ink | #1a1c2e | Text, buttons, chosen things |
| Ink 2 | #2d304a | Buttons under the pointer |

### Secondary Colors

| Name | Hex | Use |
| --- | --- | --- |
| Wax yellow | #ffc531 | The brand colour: staff side bar, sign-in, icon, poster |
| Towel sky | #a9d3f5 | Tiles, the queue, booked chairs |
| Balm pink | #f4a7b0 | Tiles, gift cards |
| Mint | #7fc8a9 | Tiles, finished chairs |

### Accent Colors

| Name | Hex | Use |
| --- | --- | --- |
| Pole red | #d93a22 | One loud block per page, and the "now" line |
| Pole red dark | #b32d18 | Errors and buttons that cannot be undone |

### Neutrals

| Name | Hex | Use |
| --- | --- | --- |
| White | #ffffff | Pages, lists, tables |
| Grey 1 | #f3f4f7 | Panels and forms |
| Grey 3 | #dcdfe6 | Lines |
| Grey 6 | #5d5f75 | Second-rank text |

Colour lives in tiles that touch. Lists, forms and tables stay white and grey, so people can read numbers for hours.

### Contrast, measured

| Text on background | Ratio | Fine for |
| --- | --- | --- |
| Ink on white | 16.8 | Everything |
| Ink on yellow, sky | 10.6 | Everything |
| Ink on pink, mint | 8.6 or more | Everything |
| White on pole red dark | 6.3 | Everything |
| Grey 6 on white, on grey 1 | 6.2, 5.7 | Everything |
| White on pole red | 4.6 | Everything; keep it 16px or larger |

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
| `public/icon.svg` | App icon: ink mark on yellow |

- Clear space: the height of the mark's beard on every side.
- Smallest: word 80px wide, mark 16px high.
- Ink on white, yellow, sky, pink or mint. White on ink or red. Nothing else.
- Do not stretch, outline, tilt or shade it, or set the word in one weight.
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

- **Heads** (`src/heads.ts`): flat shapes on a square tile, front view, no outline and no gradient except the fade itself. Eyes shut at rest, open when someone points, a smile when chosen.
- **Photos**: real cuts from this shop, front light, plain wall. Ask the client first.
- **Icons**: Lucide, one stroke width, always beside a word unless the meaning is universal.

## 6. Shape and movement

| Thing | Rule |
| --- | --- |
| Tiles, bars, calendar items | Square corners, edges touch |
| Buttons, inputs | 10px corners, 48px high |
| Sheets | 18px corners |
| Page load | The hair drops on, once |
| Feedback | 0.14s for a press, 0.28s for something opening |

Nothing loops. With "reduce motion" on, nothing moves.

## 7. Posts and posters

Ready-made pictures are in `assets/banners/launch/`; `node assets/banners/launch/make.mjs` draws them again. One headline, one button, and the wall.
Keep words out of the top and bottom 250px of a story, where the phone draws its own controls.
