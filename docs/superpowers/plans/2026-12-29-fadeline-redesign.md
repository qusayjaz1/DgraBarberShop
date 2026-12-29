# Fadeline 4 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Redesign Fadeline around the haircut wall, add Hebrew, and add the counter features in the spec.
**Architecture:** Same pure `Request -> Response` API over one stored document. New collections are filled in on load by
`upgrade()`. Localised fields keep the `name` / `nameAr` / `nameHe` pattern, read through `shared/lang.ts`.
**Tech Stack:** React 19, Vite 8, motion, Rubik variable, Netlify Functions + Blobs, vitest.
**Spec:** docs/superpowers/specs/2026-12-29-fadeline-redesign.md

## Global Constraints
- English is the default whatever the browser says. `Lang = 'en' | 'ar' | 'he'`.
- No old brand names. No model names in code or commits. Nothing is deployed.
- Every screen works at 375px, in all three languages, with no WCAG A/AA violations.

## Review Focus
1. Two people in a group choose the same service: the length must count it twice.
2. The last item in stock is sold from two phones at once: one sale, one clear refusal.
3. A gift card worth less than the bill: the rest is paid by cash or card, the balance ends at 0.
4. Data saved by the previous version has none of the new fields: it must open.
5. An owner fills in only English: Arabic and Hebrew customers see English, not blanks.

## Tasks
- [x] 1. `shared/lang.ts` (`langs`, `say(x, key, lang)`), types, `upgrade(db)` in `server/db.ts`, Hebrew templates. Test: `tests/languages.test.ts`
- [x] 2. Cuts (`styles`), group booking (`guests`), standing bookings (`repeat`), day-off range (`until`). Test: `tests/booking-extras.test.ts`
- [x] 3. Products, sales, gift cards, expenses, report totals. Test: `tests/counter.test.ts`
- [x] 4. `src/lib/words.ts`, `src/lib/he.ts`, three-way picker. Test: every key has the same `{fields}` in all three
- [x] 5. `src/heads.tsx` (12 cuts, fade height, expressions), logo concepts, tokens, icons
- [x] 6. Customer screens
- [x] 7. Staff screens, waiting-room screen
- [ ] 8. Flows, axe and overflow in three languages; outside review; fixes
- [ ] 9. Brand guide, banners, deck, project skill, README, demo
