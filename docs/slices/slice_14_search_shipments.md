# Slice 14: Search My shipments

Status: Built (2026-12-07). Graham chose it from the agent's ranked list ("let's do 1 first") and, after the agent estimated that most small shippers ship too rarely to need it, kept it: it is for retaining the most valuable repeat shippers, even though they are a minority.

## Goal
A shipper with many bookings can find one by what they remember: a city, a carrier or the booking number, and by when it picks up. Slice 9 already gave the list pages and a status filter; this slice adds a text search and a pickup-date range that work together with them.

## In scope
- `GET /api/bookings/` accepts `search`, `pickup_from` and `pickup_to` beside `status` and `page`. All filters combine with AND; the order (newest booked first) and the page size do not change.
- Front end: on `/shipments`, a search box with a Search button, two date fields (Pickup from, Pickup to), the existing status filter, and a "Clear filters" button. The words, dates, status and page live in the address.

## Out of scope
- Sorting, a carrier filter, a booked-date range, choosing the page size, export, saved searches.
- Searching ZIP codes, streets, contacts or instructions (D-038).
- Search as you type, highlighting the match in the row.
- A database index (D-042).
- Any change to what a row shows, to booking, to quotes or to the models.

## Rules
- `search`: trimmed; empty means no search; at most 100 characters and 5 words, else 400. Every word must match. A word matches a booking if it is the booking number (`BK-000012` or `12`, case-insensitive), is part of the origin city or the destination city, or is part of the carrier name, ignoring case. `%` and `_` are ordinary characters.
- `pickup_from`, `pickup_to`: `YYYY-MM-DD`, both ends included, either may be left out. Not a real date: 400 naming the field. `pickup_from` after `pickup_to`: 400.
- Validation runs before anything is read, and the first error wins in this order: `status`, `search`, `pickup_from`, `pickup_to`, the range.
- A page past the end is still 404; a search with no matches is 200 with `count` 0.

## Worked examples
Drafted by the agent from the rules; they hold no prices. Graham to confirm or change.

Anne has BK-000001 Dallas, TX to Chicago, IL with XPO, pickup Dec 10; BK-000002 Dallas, TX to Atlanta, GA with Estes, pickup Dec 21; BK-000003 Austin, TX to Chicago, IL with Estes, pickup Jan 5; Ben has BK-000004 Dallas to Chicago.

1. `search=dallas`: BK-000002 and BK-000001 (newest first). Ben's is never listed.
2. `search=dallas chicago`: only BK-000001. Every word must match; the words may match different ends.
3. `search=chicago estes`: only BK-000003.
4. `search=BK-000002` and `search=2` and `search=bk-000002`: only BK-000002. `search=00` matches nothing (it is not a booking number).
5. `search=xpo`: only BK-000001 (carrier name).
6. `pickup_from=2026-12-10&pickup_to=2026-12-21`: BK-000002 and BK-000001; both end dates are inside the range.
7. `pickup_from=2026-12-11`: BK-000003 and BK-000002.
8. `search=dallas&status=delivered` where only BK-000001 is delivered: BK-000001.
9. `search=%`: no match (not "everything").
10. A `search` of six words: 400 "Use at most 5 words."
11. `pickup_from=2026-02-30`: 400 on `pickup_from`. `pickup_from=2026-12-21&pickup_to=2026-12-10`: 400 on the range.
12. On the page, Anne types "dallas", presses Enter, sees two rows and the address `?search=dallas`; she picks a status and stays on the same words; Clear filters removes everything from the address.

## Numbered cases (each becomes a test)
1. `search` matches a city at either end, ignoring case.
2. `search` matches a carrier name, ignoring case.
3. `search` matches the booking number in all three spellings (`BK-000012`, `bk-000012`, `12`); a number with no booking matches nothing; digits never match a ZIP.
4. Several words: every word must match; the words may match different fields.
5. `%` and `_` are plain characters; a blank or spaces-only search is no search.
6. Over 100 characters and over 5 words are each 400 on `search`; exactly 100 and exactly 5 are fine.
7. `pickup_from`, `pickup_to` and both: ends included; either alone works.
8. Bad date: 400 naming that field; from after to: 400.
9. Error order (status, search, dates, range) when several are wrong.
10. Search, dates and status combine; paging keeps the filters (`next` and `previous` links carry them).
11. Only the signed-in account's bookings appear, whatever the filters; signed out is 401.
12. The query count is the same with 1 booking and with 30, with and without filters.
13. OpenAPI: the three parameters, the 400, regenerated `docs/openapi.yaml` and `schema.d.ts`.
14. Front end: the page renders the search box, the two date fields, the status filter and Clear filters; each is labelled.
15. Front end: submitting sends `search` once (not on each keystroke); empty text sends none.
16. Front end: dates send `pickup_from` and `pickup_to`; each change goes back to page 1.
17. Front end: words, dates, status and page are read from the address on load (a reload or a shared link shows the same list); a bad date or an unknown status in the address is ignored.
18. Front end: no matches shows "No shipments match" and Clear filters; with no filters and no bookings the first-time empty state is unchanged.
19. Front end: a 400 from the API (a range the shipper typed backwards) shows its message by the fields and keeps the old list's controls usable.
20. Front end: Previous and Next keep all filters in the address and in the request.
21. Front end: Book again still works on a filtered list.

## Definition of done
Backend and front-end checks pass (`manage.py test`, `ruff check`, `ruff format --check`, `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`); `docs/openapi.yaml` and `schema.d.ts` are current; mutation checks, one change at a time, are all caught; the app has been run with two accounts, photographed at desktop and phone width; the README (a Limitations line for D-042) is updated; a fresh clone passes everything.

## Built
All 21 numbered cases are tests: 43 backend tests in `quotes/tests/test_booking_search.py` (cases 1 to 13, plus one that a single booking ignores the list's filters and one that odd text such as a NUL character never gives a server error) and 30 front-end tests in `pages/ShipmentSearch.test.tsx` (cases 14 to 21). Checked in the running app with two accounts (Anne's four bookings, Ben's one): a search for `dallas` and Enter, dates, a reload that kept the words and days, `bk-000003` and `3`, a city and a carrier together, `100%` (no match), Clear filters, a six-word search and a backwards range (each message by its field), and Ben never seeing Anne's bookings by name or by number. Screenshots: `docs/screenshots/slice14_*.png`.
