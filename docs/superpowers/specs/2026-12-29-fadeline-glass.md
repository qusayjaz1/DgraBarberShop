# Fadeline in glass

**Asked for:** a glassy design, better than the haircut poster, keeping every feature and all three languages.

**Idea.** The barber's mirror and the barber pole. One striped glass pole stands behind the app; every screen is a sheet of frosted glass in front of it. The haircuts are twelve panes set in the mirror.

**Approaches weighed**
| | For | Against |
| --- | --- | --- |
| Frost over blurred colour blobs | Quick | Every glass site looks like this; says nothing about a barber |
| Dark glass with lights | Dramatic | Hard to read in a bright shop; far from the brand |
| **Light glass over a barber pole (chosen)** | The stripes show the frost working, and the object belongs here | Red stripes behind text, so contrast must be measured |

**Rules**
- Text keeps 4.5:1 on the glass even with the worst stripe behind it. Lists and money sit on thicker glass.
- One sheet blurs; what sits inside it is only a lighter fill. No blur inside blur.
- Solid sheets when the browser has no blur, or the person asked for less transparency or more contrast.
- On opening, the steam clears from the mirror once. After that the pole turns only when the person scrolls or moves a step.
- The logo stays flat. Chosen things and main buttons stay solid ink.

**Plan**
- [x] 1. Contrast test on the tokens, then the tokens
- [x] 2. The pole, the customer pages
- [x] 3. Staff pages, sign-in, TV
- [x] 4. Measured contrast on real pages, axe, three languages, phone and desktop, speed
- [x] 5. Brand guide, launch pictures, deck, demo

**Found on the way**
- The page's own background hid the pole; it now sits on `html` only.
- Small grey text over a red stripe measured 4.2:1. The grey and the dark red were darkened and the saturation lowered; the lowest is now 4.8:1.
- White-on-glass fills vanish on the staff pages, so panels there are tinted.
