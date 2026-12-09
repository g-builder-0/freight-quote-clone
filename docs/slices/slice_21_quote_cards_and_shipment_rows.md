# Slice 21: Quote cards and shipment rows (Book button, route shown once, items on each row)

Status: Done (2026-12-09). Chosen by Graham ("Build Slice 21 with all three") after seeing mock-ups of the Book button and the trimmed route.

## Goal
Three changes that save the shipper a step or a glance: a Book button on each quote card that can be booked, the route written once on the quotes page, and the items (for example "1 pallet, 1000 lb") on each My shipments row.

## What was found first (2026-12-09)
- The route is on screen twice on the quotes page (the truck line, then "Allen, TX 75002 to Atlanta, GA 30301"), not three times as first said. The same two parts are on the booking page, through the shared `RouteLine`.
- The quote card is a single `<button>`. A Book button cannot sit inside it (a button inside a button is invalid and breaks keyboards and screen readers), so each card becomes a small group holding the card button and, when bookable, a Book button beside it.
- The My shipments rows come from `BookingSummarySerializer`, which has no item details, so item 3 needs a small API addition.

## In scope
- Front end: on a bookable card a "Book" button goes to the same page as the pop-up's Book (D-100). Cards that cannot be booked keep their reason text and get no button.
- Front end: the truck line shows each end's city, state and ZIP; the separate route sentence is no longer shown but stays for screen readers (D-101). Quotes page and booking page.
- Back end: each row of `GET /api/bookings/` gains `items`, a list of the request's handling units (type, quantity, weight each) (D-102). `docs/openapi.yaml` and `schema.d.ts` regenerated. The query count must not grow with the rows.
- Front end: My shipments rows show the items with the same wording as the quotes page (D-103).
- README, decisions, screenshots.

## Out of scope
- The phone bottom bar; a Book button anywhere else.
- Changing what the pop-up shows, or how booking is judged.
- Weight with thousands separators (the existing wording is kept).
- Item details on the single-booking endpoints.

## Rules
- The card button still opens the details pop-up. The Book button never opens it.
- The Book button's name says which quote: "Book Mid, $221.76".
- A card that cannot be booked has no Book button.
- The route text for screen readers is the same sentence as before ("Allen, TX 75002 to Dallas, TX 75201").
- `items` carries only `unit_type`, `quantity` and `weight_lb`: nothing private, no descriptions.
- A row's items read like the quotes page: "1 pallet, 1000 lb", "1 pallet, 2 crates, 1400 lb".

## Worked examples
Drafted by the agent; Graham to confirm or change.
1. A bookable Mid quote at $221.76: the card shows its usual details and a "Book" button; pressing it opens `/quotes/<id>/book`.
2. A quote already booked: the card shows "This quote has already been booked." and no button.
3. Allen 75002 to Dallas 75201: the truck line reads "Allen, TX 75002" and "Dallas, TX 75201"; no separate sentence is visible.
4. A booking whose request had one pallet of 1000 lb: its row reads "1 pallet, 1000 lb". Two units, a 1200 lb pallet (quantity 1) and 2 crates of 100 lb each: "1 pallet, 2 crates, 1400 lb".

## Numbered cases (each becomes a test)
Back end, `quotes/tests/test_booking_list.py`:
1. A row's `items` lists the request's units with `unit_type`, `quantity` and `weight_lb` (and the row's field set is exactly the summary fields plus `items`).
2. Two units give two entries; a shipper's other bookings never mix in.
3. The number of queries does not grow with the bookings (the existing case 7 stays true).
4. The schema describes `items`; `docs/openapi.yaml` and `schema.d.ts` are current.
Front end:
5. `quotes/format.test.ts`: `itemsSummary` works on a row's `items` (one type, two types, quantity above 1).
6. `pages/Shipments.test.tsx`: each row shows its items text.
7. `pages/QuotesScreen.test.tsx`: a bookable card has a "Book <carrier>, <price>" button; pressing it goes to the booking page and does not open the pop-up.
8. A card that cannot be booked has no Book button and still shows its reason.
9. Pressing the card itself still opens the pop-up; no button sits inside another button.
10. The truck line shows the city, state and ZIP of both ends; the route sentence is present for screen readers and hidden on screen (quotes page and booking page).

## Definition of done
All cases pass; `python manage.py test`, `ruff check .`, `ruff format --check .`, `makemigrations --check`, and in `frontend/` `npm test` (also with `TZ=UTC`), `typecheck`, `lint`, `build` pass; mutation checks each fail a test; real app looked at (desktop and phone width); CI green after the push.
