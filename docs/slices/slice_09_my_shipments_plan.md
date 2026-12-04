# Slice 9 plan: My shipments

A record, not an approval gate. Departures are written at the bottom.

## Steps
1. Spec drafted (`slice_09_my_shipments.md`); decisions D-016 to D-020 logged in `docs/decisions.md`.
2. Back-end tests first: `test_booking_list.py` (cases 1 to 9), additions to `test_openapi_schema.py` (case 10).
3. API: `BookingSummarySerializer`, `list` on `BookingViewSet` (owner-filtered, `select_related` the quote and its request, `status` filter validated), schema entry in `quotes/schema_serializers.py` if needed.
4. Schema: `python manage.py spectacular --file docs/openapi.yaml`, `npm run generate:types`.
5. Front-end tests first (cases 11 to 17), then: `src/api/shipmentReads.ts`, `src/pages/ShipmentsPage.tsx`, header link in `AccountBar`/`App.tsx`, `steps.ts` (no step bar), `styles.css`, `fakeApi` unchanged if possible.
6. Run everything; mutation checks (drop the owner filter, drop `select_related`, break the status filter, break the page link); run the real app with two accounts and take screenshots at desktop and phone width; README, decisions, spec status.
7. Commit in Graham's folder after he approves the message and file list; Graham pushes; then a clean-clone check.

## Files
Back end: `quotes/serializers.py`, `quotes/views.py`, `quotes/schema_serializers.py`, `quotes/tests/test_booking_list.py` (new), `quotes/tests/test_openapi_schema.py`, `docs/openapi.yaml`.
Front end: `src/api/schema.d.ts`, `src/api/shipmentReads.ts` (new), `src/pages/ShipmentsPage.tsx` (new), `src/pages/Shipments.test.tsx` (new), `src/App.tsx`, `src/account/AccountBar.tsx`, `src/components/steps.ts`, `src/styles.css`.
Docs: `README.md`, `docs/decisions.md`, this plan and the spec, screenshots.

## Decisions relied on
D-007 and D-008 (owner reached through the quote request; another account's record is a 404), D-009 (401 message) and the new D-016 to D-020.

## Departures from the plan
- The status filter's schema needed `BookingStatusEnum` added to `ENUM_NAME_OVERRIDES` in settings so the filter and the booking share one list (otherwise the schema generator names it `StatusDa2Enum` and warns).
- An old test (`test_methods_that_are_not_offered_are_405`) asserted that `GET /api/bookings/` was 404; it now asserts the list works and POST is 405.
- The fake API records the query string (`Call.search`) so tests can read `?page=` and `?status=`.
- The row layout was changed after the first screenshots (carrier, pickup and booked date on one line, price on the right) and the header now wraps on phone width so the title stays on one line.
