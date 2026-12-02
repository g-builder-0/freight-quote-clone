# Slice 7: front-end features (spec)

Status: BUILT (2026-12-02). Graham approved the worked examples and the screenshots on 2026-12-02. Graham asked for more front-end features, "especially visually enhancing ones", and chose all four from the agent's shortlist: quote badges, a step progress bar, a home page with a hero, and a route graphic with loading skeletons. No API change.

## Goal
Make the shipper's path easier to read at a glance: where they are (step bar), which quote to look at first (badges), what the site is and how it works (hero), and what is happening while data loads (skeletons), with a route graphic on the summaries.

## Decisions made by the agent (Graham can overrule each through its decision row)
- The "home page" is a hero section on top of page 1 of the quote form (the `/` route), not a separate route. A separate home route would move the form to a new URL and change many tests and links for no gain; the hero can be split out later.
- The step bar shows five steps: Shipment, Items, Quotes, Book, Confirmed. Steps are not links (clicking back could lose typed values or change what a screen does). It is not shown on the bill of lading and label pages (print pages).
- Badges are computed in the browser from the quotes already on the screen, only among bookable quotes. "Lowest price" goes to the lowest total, "Fastest" to the fewest transit days. If two or more bookable quotes tie, all of them get the badge; if every bookable quote ties on a measure, or only one quote is bookable, nobody gets that badge (a badge that every card has says nothing).
- Carrier logo: a circle with the carrier's initials, in one of five dark colors picked by a fixed rule from the carrier name, so a carrier always has the same color. Decoration only (hidden from screen readers).
- Route graphic: two dots joined by a dashed line with a small truck, city and state under each dot. Decoration only; the existing text line stays for screen readers and tests.
- Skeletons replace the plain "Loading…" lines on the form layout, quotes, booking and confirmation screens. The same status text stays for screen readers. The shimmer stops when the browser asks for reduced motion.
- All new colors are checked for contrast (4.5:1 for text). Nothing relies on color alone. No new dependencies, fonts or images.

## Worked examples (proposed by the agent; each becomes a test)
1. Quotes of $773.62 in 4 days (Cheap and slow), $913.85 in 3 days (Mid) and $1085.04 in 2 days (Fast and pricey), all bookable: Cheap and slow shows "Lowest price", Fast and pricey shows "Fastest", Mid shows neither.
2. When one bookable quote is both the lowest price and the fastest, its card shows both badges.
3. A quote that is not bookable never shows a badge and is ignored when finding the lowest and fastest. With only one bookable quote, no card shows a badge.
4. Two bookable quotes tie at $500.00 and a third costs $600.00: both $500.00 cards show "Lowest price". If all bookable quotes cost the same, no card shows "Lowest price".
5. The step bar lists Shipment, Items, Quotes, Book, Confirmed in that order. On `/` the current step is Shipment, on `/items` Items, on the quotes screen Quotes, on the booking screen Book, on a booking confirmation Confirmed. Steps before the current one are marked done; steps after it are not. The current step has `aria-current="step"`.
6. The bill of lading page and the labels page show no step bar.
7. Page 1 shows the hero: a headline, and three steps ("Tell us what you are shipping", "Compare quotes", "Book and print your documents"); page 2 (`/items`) and the other screens do not.
8. The quotes screen and the booking screen show the route graphic for Allen, TX to Atlanta, GA (cities and states only), hidden from screen readers, and the existing text line (with the ZIP codes) is still there.
9. While a screen is loading it shows skeleton shapes and the same status message as before; when the data arrives the skeleton is gone.

## Cases the agent derived (for review)
10. Carrier colors: the same name always gives the same color and initials ("Mid" gives "M", "Fast and pricey" gives "FP", a one-word name gives its first letter, an empty name gives no circle).
11. Badges are part of the card's button text, so a screen reader hears them; the logo circle and route graphic are `aria-hidden`.
12. The step bar is hidden from print (`@media print`), and the cancelled booking page still shows Confirmed as the current step.
13. Contrast of every new text and background pair is checked with the WCAG formula (4.5:1; 3:1 for large text and control borders).
14. All existing tests pass except where a test asserted something this slice deliberately changes (listed for Graham); ruff, oxlint, tsc, the build and the back-end suite pass.
15. Screenshots of every changed screen at 390 px and 1100 px.

## Out of scope
A separate home route, clickable steps, any API or back-end change, sorting or filtering quotes, maps with real geography, animations other than the skeleton shimmer, dark mode, and rewording of existing text.

## Built
- New: `quotes/badges.ts` (badges, carrier initials and color), `quotes/CarrierLogo.tsx`, `components/steps.ts`, `StepBar.tsx`, `RouteLine.tsx`, `Skeleton.tsx`, `Hero.tsx`, with tests for the badge rules and the step bar.
- Changed: `App.tsx` (step bar above the page), the quotes, booking and confirmation pages and the form layout (skeletons, route graphic, logos, badges), page 1 of the form (hero), `styles.css`.
- A stub booking in `BookingScreen.test.tsx` lacked `booked_at` (left from Slice 4) and logged "Invalid time value"; it now has one.
- Screenshots: `docs/screenshots/slice7_*.png` (home with hero, quotes with badges, booking, skeleton, confirmation, items; desktop and phone where shown).
- No API, model or schema change.
