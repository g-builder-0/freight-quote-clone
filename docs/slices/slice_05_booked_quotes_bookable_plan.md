# Slice 5 backend change 3: a booked quote is not bookable (implementation plan)

Status: APPROVED 2026-11-30 ("i approve"). Build in progress. Spec: `slice_05_booked_quotes_bookable.md`.

## Steps (tests first)
1. Write cases 1 to 8 as failing tests in `quotes/tests/test_check_bookable.py`, `quotes/tests/test_booking_service.py` and `quotes/tests/test_quote_api.py`; run them red.
2. Count the queries one quote read makes today (list endpoint with 3 quotes), so the change can be compared.
3. Move the two booking checks into `Quote.check_bookable`; make `book_quote` call it after taking the lock; keep the integrity-error handling.
4. If the list endpoint now makes extra queries per quote, load the bookings with the quotes (one query for the request's bookings) rather than one per quote; add a test that fixes the count.
5. Regenerate `docs/openapi.yaml` and `frontend/src/api/schema.d.ts` with the project's commands; run the front-end suite (the types test).
6. Run the whole back-end suite, ruff, and mutation checks (for example: cancelled booking treated as active, sibling check removed, order of reasons swapped), each caught by a test.
7. Decisions row, note in `slice_03_booking.md`; patch verified on a clean copy, applied to Graham's folder; he runs the checks, commits and pushes; the agent does not commit or push.

## Risks I will watch
- **Race between two bookings:** the lock stays where it is; case 7 and the existing concurrency tests must still pass.
- **Hidden dependence on the old behavior:** any existing test that expected a booked quote to be bookable is listed, not quietly rewritten.
- **Extra queries on the list endpoint:** step 2 and 4.

## Questions for Graham
None open.
