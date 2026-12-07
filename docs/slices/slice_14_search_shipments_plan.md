# Slice 14 plan: Search My shipments

A record, not an approval gate. Departures are written at the bottom.

## Steps
1. Spec drafted; decisions D-036 to D-042 logged.
2. Back end, tests first: filter parsing and validation in one small function in `quotes/` (a new `booking_filters.py`), used by `BookingViewSet.filter_queryset`; then the OpenAPI parameters; regenerate `docs/openapi.yaml` and `schema.d.ts`.
3. Front end, tests first: `api/shipmentReads.ts` (filters object in place of a status argument), `pages/ShipmentsPage.tsx`, `shipments/messages.ts`, `styles.css`.
4. Full checks; mutation checks (drop the owner filter, any word instead of every word, case-sensitive match, `%` as a wildcard, range end excluded, filters dropped from the next link, search on every keystroke, a bad date in the address sent to the API); real app with two accounts and screenshots.
5. README, spec status; commit after Graham approves the message and file list; Graham pushes; clean-clone check.

## Files expected
Back end: `quotes/booking_filters.py` (new), `quotes/views.py`, `quotes/tests/test_booking_search.py` (new); `docs/openapi.yaml`.
Front end: `api/shipmentReads.ts`, `api/schema.d.ts`, `pages/ShipmentsPage.tsx`, `shipments/messages.ts`, `styles.css`, `pages/ShipmentSearch.test.tsx` (new), and the Slice 9 page tests if they call the changed hook.
Docs: `README.md`, `docs/decisions.md`, this spec and plan, screenshots.

## Decisions relied on
D-016 to D-020 (the list), D-017 (the row shows no contacts), D-036 to D-042, and the four added while building, D-043 to D-046.

## Departures from the plan
- **Spec example dates:** the spec's BK-000002 had a pickup on Sunday 20 Dec, which the pickup rule refuses, so the test and the spec now use Monday 21 Dec. The spec's made-up carrier names (XPO, Estes) are not in the tariff fixture, so the tests use the fixture's carriers ("Cheap and slow", "Mid", "Fast and pricey") in the same shapes.
- **Tests:** backend 586 to 629 (43 new, all in `test_booking_search.py`); front end 255 to 285 (30 new in `ShipmentSearch.test.tsx`; one older test in `Shipments.test.tsx` changed its wording). One run of the front-end suite before any change showed 2 failures and the next showed none (timeouts under load, not a code fault).
- **Dead code removed:** a guard that kept a very long number out of the database lookup was never needed (Django answers "no booking" for it); a test with a 38-digit number proves it.
- **Mutation checks:** 24 backend and 26 front-end changes, one at a time. Five survived at first: (1) case-sensitive city and carrier matching (two changes) is an equivalent change on SQLite, where "contains" ignores case anyway, so `icontains` stays for other databases and no test can tell them apart here; (2) the number guard above, now removed; (3) filters running on a single booking's endpoints, which needed a test (added); (4) dates alone not counting as a filter, which needed a test (added). All are caught now, except the two equivalent ones in (1).
- **Look:** the first screenshots showed the search box in the browser's plain style because the shared input rule did not list `type="search"`; added.
- **Decisions added while building:** D-043 to D-046 (dates apply with Search, one Clear filters button, where a 400 is shown, the words in the address are left to the API).
- **Not covered:** the NUL character in a search was checked on SQLite only (no server error); PostgreSQL rejects NUL in text, so a real deployment would want the search to refuse control characters. Case folding of accented letters differs by database (SQLite does not fold them).
