# Slice 20 plan: Three everyday touches

A record, not an approval gate. Departures are written at the bottom.

## Steps
1. Read the code (done): `QuoteFormPage1.tsx`, `quotes/format.ts`, `QuotesPage.tsx`, `BookingPage.tsx`, the status rules in `styles.css`, `quotes/pickup.py`, `LimitsView`.
2. Spec drafted; decisions D-093 to D-098 logged.
3. Back end, tests first: `quotes/tests/test_pickup_dates.py` (cases 1 to 7). Then `next_business_days` in `quotes/pickup.py`, `PickupDatesView` in `views.py`, its serializer in `schema_serializers.py`, the route in `urls.py`. Regenerate `docs/openapi.yaml`, then `schema.d.ts`.
4. Front end, tests first: `quotes/format.test.ts` (expiry), `pages/PickupChoices.test.tsx`, `shipments/statusColors.test.ts`. Then `api/usePickupDates.ts`, the buttons on `QuoteFormPage1.tsx`, the new `expiryShort` in `quotes/format.ts`, the in-transit colour in `styles.css`. Update the existing tests that expected "Expires Nov 19".
5. Full checks, then mutation checks (see the spec).
6. Run the real app and take screenshots at desktop and phone width (page 1 with the buttons, quotes with the new expiry, My shipments with all five statuses).
7. README, spec status, screenshots README; show Graham the commit message and file list; commit and push after his confirmation; read the CI run.

## Files expected
Back end: `quotes/pickup.py`, `quotes/views.py`, `quotes/schema_serializers.py`, `quotes/urls.py`, `quotes/tests/test_pickup_dates.py` (new), `docs/openapi.yaml`.
Front end: `api/schema.d.ts`, `api/usePickupDates.ts` (new), `pages/QuoteFormPage1.tsx`, `quotes/format.ts`, `quotes/format.test.ts` (new), `pages/PickupChoices.test.tsx` (new), `shipments/statusColors.test.ts` (new), `styles.css`, `pages/QuotesScreen.test.tsx`, `pages/BookingScreen.test.tsx`.
Docs: `README.md`, `docs/decisions.md`, this spec and plan, `docs/screenshots/` and its README.

## Decisions relied on
D-093 to D-098; D-056 (a lost connection must not block a form); D-033 (never overwrite what the shipper typed); the design direction (Style A, AA contrast).

## Departures from the plan
- Status colours: the CSS already had colours for booked, picked up, delivered and cancelled; only in transit needed its own (D-093, D-098). An explicit `.status-booked` rule was added so the test can read all five.
- The colour test reads `styles.css` as text in the node test environment, because jsdom does not load the stylesheet.
- Checks run: 784 back-end and 360 front-end tests; 15 mutation checks (14 caught; the one survivor was a control that changes nothing); real app run with demo data at desktop and phone width.
