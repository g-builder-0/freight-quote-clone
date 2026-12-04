# Slice 9: My shipments

Status: Built (2026-12-03). Built by the agent from Graham's request ("ok lets implement it", answering the recommendation of a "My shipments" list as the next slice).

## Goal
A signed-in shipper can find the bookings they made earlier. Today a booking can only be reached by its URL, so a shipper who signs out and comes back cannot find it. This slice adds a list of the account's own bookings (a "shipment" is a booking) with a status filter and pages, a "My shipments" link in the header, and a link from each row to the booking's confirmation page.

## In scope
- `GET /api/bookings/`: the signed-in account's bookings, newest booked first, 20 to a page, with the standard `count / next / previous / results` envelope. Each result is a short summary, not the full booking.
- A `status` filter on that list: `?status=booked` (or `picked_up`, `in_transit`, `delivered`, `cancelled`).
- Front end: a "My shipments" page at `/shipments`, a header link beside the email, a status filter, Previous and Next buttons, an empty state with a link to start a quote, and a link from each row to `/bookings/<id>`.
- The same isolation rule as Slice 8: only the account's own bookings are listed, and the list is 401 when signed out.

## Out of scope
- Listing quote requests or quotes (quotes expire and a request that was never booked is not a shipment; the existing quote-request list stays as it is).
- Searching, sorting by other columns, choosing the page size, exporting, "ship this again".
- Contacts, events and the bill of lading in the list (they stay on the booking's own endpoints).
- Changing, deleting or cancelling from the list.

## Summary fields
`id`, `booking_number`, `status`, `carrier` (`code`, `name`), `confirmation_total` (the quote's price, as on the booking), `booked_at`, `pickup_date`, `origin` and `destination` (each `city`, `state`).

## Worked examples
Drafted by the agent from the domain rule; they hold no prices to get wrong. Graham to confirm or change.

1. Anne has three bookings: one booked, one delivered, one cancelled. Her list shows all three, newest first, and `count` is 3.
2. Anne filters by `delivered`. Only the delivered booking is listed.
3. Ben, signed in, lists his bookings. He has none: `count` 0 and an empty `results`. Anne's bookings never appear.
4. Anne has 23 bookings. Page 1 holds 20 and has a `next` link; page 2 holds 3 and has no `next`; page 3 is 404 (the standard answer for a page past the end).
5. Someone not signed in asks for the list: 401 "Sign in to continue."
6. Anne asks for `?status=lost`: 400 with the allowed values named.
7. On the page, Anne clicks a row and lands on that booking's confirmation page.

## Numbered cases (each becomes a test)
1. The list holds only the signed-in account's bookings, newest booked first (ties broken by id, as the model orders them).
2. Signed out: 401.
3. Each result has exactly the summary fields, and its values match the booking, its quote and its quote request.
4. Paging: 20 to a page; `next` and `previous` correct; a page past the end is 404.
5. `status` filter returns only that status; each of the five values works; no filter returns all.
6. An unknown `status` value is 400 and names the allowed values.
7. The list needs a fixed number of queries however many bookings there are (no one-query-per-row).
8. Another account's bookings never appear, whatever the filter or page.
9. `GET /api/bookings/` does not allow POST, PUT or DELETE (405), as before for a single booking.
10. OpenAPI: the list operation is described with its `status` parameter, a 200 page, a 400 and a 401; `docs/openapi.yaml` and `schema.d.ts` are regenerated.
11. Front end: signed in, the header shows a "My shipments" link that opens `/shipments`; signed out, the page redirects to sign-in and returns after.
12. Front end: the page shows one row per booking with booking number, route, carrier, pickup date, price, status and booked date; each row links to its confirmation page.
13. Front end: the status filter changes the request (`?status=`) and resets to page 1; "All" removes it.
14. Front end: Previous and Next buttons follow the API's `previous` and `next`, are disabled at the ends, and the page number is kept in the address (a reload stays on the page).
15. Front end: empty list shows a plain message and a link to start a quote; an empty filtered list says no shipments match, with a way to clear the filter.
16. Front end: loading shows the skeleton; a failed load shows an error with a Try again button; a mid-session 401 goes to sign-in (already handled by the client).
17. Front end: the step bar is not shown on the shipments page.

## Definition of done
`python manage.py test` and `ruff check .` and `ruff format --check .` pass; `npm test`, `npm run typecheck`, `npm run lint` and `npm run build` pass; the committed `docs/openapi.yaml` and `schema.d.ts` are current; the real app has been run with two accounts (each sees only their own list) and the page photographed at desktop and phone width; the README is updated.

## Built
All numbered cases are tests (backend 532 new and existing tests, front end 164). Checked in the running app through the Vite proxy: Anne's three bookings (one cancelled, one moved to in transit by `advance_booking`) listed newest first; the status filter and its address (`?status=in_transit`); a click on a row opening its confirmation page; Ben, a second account with no bookings, sees the empty state and gets 404 on Anne's booking; `?status=lost` is a 400 that names the five values; signed out is 401. Mutation checks, each one change at a time, all caught: removing the owner filter (6 tests fail), removing `select_related` (1), ignoring the status filter (5), accepting an unknown status (1), Next going two pages (1), the filter keeping the page (1), a wrong row link (1), not ignoring an unknown status in the address (1), the header link pointing elsewhere (1). Screenshots: `docs/screenshots/slice9_*.png`.
