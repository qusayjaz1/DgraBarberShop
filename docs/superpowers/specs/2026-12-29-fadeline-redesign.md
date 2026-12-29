# Fadeline 4: the haircut wall, three languages, and the missing counter work

## Intent
The first rebuild works but looks like a tidy booking site. Every barbershop already has the best booking screen
there is: the numbered haircut poster. You point, the barber nods. Fadeline 4 is that poster.

English is the main language. Arabic and Hebrew are complete, right to left, and one tap away.

## Approaches considered (mockups drawn and compared)
1. The blue jar: tiled wall, chrome, a jar whose level is the live wait. Handsome, but the picture is decoration.
2. The pole at night: navy, serif, a turning pole. Strong image, but it is every barber brand's image.
3. **The haircut wall (chosen).** The picture *is* the control: tap cut 4 and you are booking cut 4. It says the
   price, it works without reading, it mirrors for Arabic and Hebrew, and one typeface (Rubik) draws all three scripts.

## Look
- Colour: ink `#1a1c2e`, pole red `#d93a22`, wax yellow `#ffc531`, towel blue `#a9d3f5`, balm pink `#f4a7b0`,
  mint `#7fc8a9`, white. Colour lives in tiles that touch. Lists, forms and tables stay white and grey.
- Type: Rubik 300 to 900, one family. Headlines 900. The logo is the name losing weight letter by letter: a fade.
- Shape: things that touch are square; things you press have a 10px radius.
- Motion: hair drops onto the heads once on load. Eyes open when you point, a smile when chosen. Nothing loops.

## New for customers
Pick a cut by number · fade height shown on that head · book for up to 4 people in one go, one after another in the
same chair · products on the shelf · Hebrew.

## New for the barber
The chosen cut drawn on the booking · sell products and take gift cards at checkout · standing appointments
(every 1 to 8 weeks) · days off over a range · clients who have not been back in six weeks, with a ready message.

## New for the owner
Haircut wall editor (own photo or drawing, linked service, order) · products with stock and low-stock warning ·
gift cards · expenses · what the shop keeps after pay and expenses · takings by cash, card and transfer ·
waiting-room screen for a TV.

## Rules that matter
- Text in a missing language falls back to English, never to a blank.
- A group books one unbroken stretch or nothing. Each person has their own code and can cancel alone.
- Standing appointments skip dates that are taken and say which.
- Stock can never go below zero. Undoing a checkout returns stock and gift balance.
- A gift card is money taken when it is sold. A visit paid with it still counts for the barber's pay, not again as cash.
- Existing data opens unchanged; missing fields are filled on load.

## Left out, on purpose
Online card payment (needs a payment company account), several branches, opening past midnight.
