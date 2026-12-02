# Slice 4: tracking events (spec)

Status: BUILT (2026-12-01). Worked examples 1 to 4 were approved by Graham on 2026-12-01 ("i approve"). Cases 5 to 15 are the agent's, derived from the transition table Graham decided earlier and from the choices in this document; Graham can overrule any of them through its decision row.

## Goal
A booking moves through `booked`, `picked up`, `in transit` and `delivered`, and each move is recorded as an event. The customer sees the movement as a status timeline on the booking page. Staff record events from the Django admin screen or from a terminal command. The API only lists events; it has no endpoint that creates them.

## Decided by Graham
- Option A (2026-12-01): events are created only by the admin screen and the `advance_booking` command. The API is read-only for events. Reason: the API has no sign-in, so a public write endpoint would let anyone change anyone's shipment.
- An authentication slice will be added later, so the design must let a future endpoint (role-protected, for carrier and staff accounts) be added without changing the event table or the status rules.
- Statuses and allowed changes (from the Slice 3 notes): `booked` to `picked up` or `cancelled`; `picked up` to `in transit`; `in transit` to `delivered`; `delivered` and `cancelled` are final. Cancelling is allowed only while `booked`.
- The reweigh adjustment and invoice variance stay out.

## Rules
- One function, `record_event` in `quotes/booking_service.py`, records an event and changes the booking's status in one transaction, after asking `can_transition` under a lock on the booking. The admin screen, the command and any future endpoint all call it.
- Events record only `picked_up`, `in_transit` and `delivered`. Booking and cancelling are not events (the booking already has `booked_at`, `cancelled_at` and `cancel_reason`).
- A refused change raises `BookingConflict` with the reason "A booking that is {current} cannot change to {new}." (labels in lower case, for example "A booking that is booked cannot change to delivered."). Nothing is saved.
- Cancelling a booking whose status is not `booked` is refused with "A booking that is {current} cannot be cancelled." For a cancelled booking the existing message "This booking is already cancelled." stays.
- A `TrackingEvent` row is immutable like a quote: it is created once and never changed or deleted. A correction is a new event, subject to the same rules.
- Each event stores: the booking, the new status, when it happened (`occurred_at`, the current time unless the caller passes one), a location (optional text, at most 100 characters), a note (optional text, at most 200 characters), when it was recorded (`recorded_at`), a `source` (free text: "admin" or "command" now; "api" later) and an optional link to the account that recorded it (`recorded_by`, a Django user; empty for the command).
- The API shows an event as `status`, `occurred_at`, `location` and `note` only. `source`, `recorded_at` and `recorded_by` stay internal (they identify staff).
- `GET /api/bookings/{id}/events/` returns `{"events": [...]}`, oldest first (by id), not paginated (a booking has at most three events). The booking response gains the same `events` list. Unknown booking: 404. No other method is allowed on the events URL.
- The admin screen shows tracking events and lets staff add one (booking, status, location, note); the time is always the current time. Events cannot be changed or deleted there, and bookings stay read-only.
- `python manage.py advance_booking BK-000001 picked_up [--location "..."] [--note "..."]` records an event with source "command". The status may be written `picked_up`, `picked up` or `picked-up`. A problem (unknown booking number, unknown status, refused change) prints the reason and exits with an error, saving nothing.
- The bill of lading and labels do not change. Labels stay available for every status except `cancelled`.
- Front end: the booking page heading names the status ("Booked", "Picked up", "In transit", "Delivered", "Cancelled"). A timeline of the four steps sits under it for a booking that is not cancelled: each reached step shows its date and time, location and note; steps not yet reached are dimmed and marked "Not yet". "Cancel booking" appears only while the status is `booked`.

## Worked examples (each becomes a test)
1. A booked booking is advanced to `picked_up`, `in_transit` and `delivered`. The status after each step is `picked_up`, `in_transit`, `delivered`, and the history lists the three events in that order.
2. These changes are refused with 409 and the reason, and leave the status and the history unchanged: booked to delivered, booked to in transit, delivered to in transit, cancelled to picked up.
3. A booking that is `picked_up` cannot be cancelled (409), and its status stays `picked_up`.
4. A booking with no events returns an empty `events` list; an unknown booking returns 404.

## Cases the agent derived (for review)
5. Every pair of statuses not in the table is refused by `can_transition`; the table has a row for each of the five statuses.
6. `record_event` stores the location, note, source, account, an explicit `occurred_at` and the recorded time; with no `occurred_at` the event time is the clock passed in.
7. `record_event` refuses the statuses `booked` and `cancelled` (they are not tracking events).
8. A saved event cannot be changed or deleted.
9. The command advances a booking, accepts the three spellings, and fails with the reason for an unknown booking number, an unknown status and a refused change, saving nothing.
10. Admin: a staff user adds an event (status changes, source "admin", account recorded); a refused change shows the reason on the form and saves nothing; a visitor who is not signed in is redirected to sign in; events and bookings cannot be changed or deleted in the admin.
11. API: `GET /api/bookings/{id}/events/` and the booking's `events` show the same four fields per event, oldest first; a cancelled booking shows none; POST, PUT, PATCH and DELETE on the events URL return 405.
12. Labels and the bill of lading are served for a `picked_up`, `in_transit` and `delivered` booking; labels still return 409 for a cancelled one.
13. A quote whose booking has moved on still reads "This quote has already been booked." (existing rule, unchanged).
14. Front end: for each status the heading, the timeline steps, their order and which step is current (`aria-current="step"`); times, location and note shown for a reached step; "Not yet" for the others; no timeline and no cancel button for a cancelled booking; no cancel button once `picked_up`.
15. Front end: if cancelling gets a 409 because the booking has moved on, the dialog shows the API's message, the booking is read again, and the page shows the new status.
16. The OpenAPI document and the generated types are regenerated and their tests pass; the full back-end and front-end suites, ruff, oxlint, tsc and the build pass.

## Definition of done
Examples 1 to 4 and cases 5 to 16 pass; every earlier test still passes except where a test asserted the old two-status table (each change listed for Graham); `docs/decisions.md` rows written; README endpoint table and limitations updated.

## Out of scope
A way to create events over the API (arrives with the authentication slice), webhooks, a reweigh adjustment, invoice variance, carrier-specific tracking numbers, notifications to the shipper, and a staff screen in the React app.
