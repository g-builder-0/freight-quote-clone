# Slice 5 backend change 3: a booked quote is not bookable (spec)

Status: BUILT 2026-11-30 (429 tests OK incl. 11 new, 6 mutation checks caught); waiting for Graham to run the checks and commit. Approved 2026-11-30 ("i approve"). Decided by Graham on 2026-11-30 (Q3 of the screen 3 questions): option B. Nothing is built. This changes Slice 3 (`quotes/models.py` `Quote.check_bookable`, `quotes/booking_service.py` and their tests) and the generated types.

## Goal
Screen 2 shows a quote as bookable even after it has been booked, and also the other quotes of a request that already has an active booking. The only warning is the 409 after the shipper has typed all their contacts. Graham: "i support option B". With this change the quote's own `bookable` and `not_bookable_reason` tell the truth, so screen 2 dims those cards with the reason and screen 3 can refuse them when it opens.

## Facts from the existing code (for reference, not decisions)
- `Quote.check_bookable(now)` returns the first of four reasons it cannot be booked: expired, freight class table changed, rates changed, pickup date no longer available. It does not look at bookings.
- `book_quote` (`quotes/booking_service.py`) checks, in this order and under a lock on the request row: this quote already has a booking, even a cancelled one ("This quote has already been booked."); another quote of the same request has an active (not cancelled) booking ("This quote request already has an active booking."); then `check_bookable`. A cancelled booking does not block the other quotes of its request, but it permanently blocks its own quote.
- `bookable` and `not_bookable_reason` are computed on every read by `QuoteSerializer` and are never stored.

## Rules
- The two booking conditions move into `check_bookable`, in the same order and with the same two messages, ahead of the four existing ones. A booked quote reads "This quote has already been booked." even if it has also expired.
- `book_quote` keeps its lock and its race handling (the unique constraint still guards the insert). After taking the lock it calls `check_bookable` so that the quote read and the booking attempt can never give different reasons; the explicit checks it had are removed as duplicates (agent's choice, for Graham to review).
- No other behavior changes: the 409 messages, their order, and every existing example in Slices 2 and 3 stay as they are.

## Worked examples (each becomes a test; the quote and booking data come from the existing Slice 3 fixtures)
1. A quote with no booking that is valid at the time of the check: `bookable` true, reason empty (unchanged).
2. A quote with a booked booking: `bookable` false, reason "This quote has already been booked."
3. A quote whose booking was cancelled: the same reason (a cancelled booking still uses up its own quote).
4. Another quote of a request that has an active booking: `bookable` false, reason "This quote request already has an active booking."
5. Another quote of a request whose only booking was cancelled: `bookable` true.
6. Order of reasons: a booked quote that has also expired reads "This quote has already been booked."; an unbooked quote that has expired reads "The quote has expired."
7. The reason a booking attempt returns in its 409 equals the `not_bookable_reason` the quote shows for the same state, for each of cases 2, 4 and an expired quote (so the two can never disagree).
8. Through the API: `GET /api/quote-requests/{id}/quotes/` and `GET /api/quotes/{id}/` show the new reasons for the booked quote and its sibling.
9. The OpenAPI document and the front end's generated types are regenerated; the types test still passes (the field's description text may change, its type does not).
10. Nothing else breaks: the back-end suite (418 tests plus these) is OK and ruff is clean.

## Definition of done
Cases 1 to 10 pass; every earlier test still passes unchanged except where a test asserted that a booked quote was bookable (each such change is listed for Graham); `docs/decisions.md` row written; `docs/slices/slice_03_booking.md` note updated; the number of database queries per quote on the list endpoint measured before and after (see the plan).

## Out of scope
Showing the booking number on the quote (a way to find "your booking" from the quote), changes to cancelling, and any front-end change (screen 2 shows the new reasons without code changes; its test fixtures already use the reason text).
