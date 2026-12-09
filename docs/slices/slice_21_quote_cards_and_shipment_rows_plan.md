# Slice 21 plan: Quote cards and shipment rows

A record, not an approval gate. Departures are written at the bottom.

## Steps
1. Read the code (done): `QuotesPage.tsx`, `BookingPage.tsx`, `RouteLine.tsx`, `quotes/format.ts`, `ShipmentsPage.tsx`, `BookingSummarySerializer`, the booking list view and tests.
2. Spec drafted; decisions D-099 to D-103 logged.
3. Back end, tests first: extend `quotes/tests/test_booking_list.py` (cases 1 to 3). Then `items` on `BookingSummarySerializer` and the prefetch in the list queryset. Regenerate `docs/openapi.yaml` and `schema.d.ts`.
4. Front end, tests first: `quotes/format.test.ts` (case 5), `pages/Shipments.test.tsx` (6), `pages/QuotesScreen.test.tsx` (7 to 10), `pages/BookingScreen.test.tsx` (10). Then `itemsSummary` on `items`, the card group with the Book button, `RouteLine` with ZIPs, the screen-reader route sentence, the shipment row text, the styles.
5. Full checks, then mutation checks.
6. Run the real app, screenshots at desktop and phone width.
7. README, spec status, screenshots README; show Graham the commit message and file list; commit and push after his confirmation; read the CI run.

## Files expected
Back end: `quotes/serializers.py`, `quotes/schema_serializers.py` (if the item type is described there), `quotes/views.py`, `quotes/tests/test_booking_list.py`, `docs/openapi.yaml`.
Front end: `api/schema.d.ts`, `quotes/format.ts`, `quotes/format.test.ts`, `components/RouteLine.tsx`, `pages/QuotesPage.tsx`, `pages/BookingPage.tsx`, `pages/ShipmentsPage.tsx`, `styles.css`, and the tests named above plus the shipment fixtures that need `items`.
Docs: `README.md`, `docs/decisions.md`, this spec and plan, `docs/screenshots/` and its README.

## Decisions relied on
D-099 to D-103; D-097 (expiry wording stays on the card); the design direction (Style A, AA contrast); CLAUDE.md section 5 (dialogs and keyboard use).

## Departures from the plan
- The new `items` field also needed `BookingItemSerializer` in `quotes/serializers.py` (not `schema_serializers.py`) and an update to the existing schema test for the booking list.
- Existing quotes-screen tests found cards by name; with the Book button beside each card the name matched twice, so their helper now picks the card button itself.
- The pop-up's own Book button is unchanged; the new test file `pages/QuoteCards.test.tsx` holds cases 7 to 10 for the quotes page.
- Checks run: 786 back-end and 368 front-end tests; 14 mutation checks, all caught; real app run at desktop and phone width.
