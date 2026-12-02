# Slice 4: tracking events (plan)

Written 2026-12-01 before coding. This is a record, not an approval gate.

## Steps
1. Back end, tests first: transition table, `TrackingEvent` model, `record_event`, changed `cancel_booking` message, command, admin, API, schema.
2. Models: add the three statuses; `TrackingEvent(ImmutableModel)`; `Booking.mark_status`; migration 0007.
3. `booking_status.py`: the new table. `booking_service.py`: `record_event`, `cancel_booking` message.
4. `management/commands/advance_booking.py`; `admin.py`: `TrackingEventAdmin`.
5. `serializers.py` / `schema_serializers.py` / `views.py`: `TrackingEventSerializer`, `events` on `BookingSerializer`, the `events` action; regenerate `docs/openapi.yaml`.
6. Front end: regenerate `schema.d.ts`; `StatusTimeline` component; page heading and cancel rules in `BookingConfirmedPage`; styles; tests.
7. Docs: decisions, README, screenshot of the timeline for the working copy only.

## Files
Back end: `quotes/models.py`, `quotes/migrations/0007_tracking_events.py`, `quotes/booking_status.py`, `quotes/booking_service.py`, `quotes/management/commands/advance_booking.py`, `quotes/admin.py`, `quotes/serializers.py`, `quotes/schema_serializers.py`, `quotes/views.py`, `docs/openapi.yaml`; tests in `quotes/tests/` (`test_booking_status.py` changed; `test_tracking_events.py`, `test_advance_booking_command.py`, `test_tracking_admin.py`, `test_tracking_api.py` new; `test_openapi_schema.py`, `test_booking_api.py`, `test_booking_model.py`, `test_booking_service.py` adjusted where they assumed two statuses).
Front end: `frontend/src/api/schema.d.ts`, `frontend/src/confirmation/StatusTimeline.tsx`, `frontend/src/confirmation/messages.ts`, `frontend/src/pages/BookingConfirmedPage.tsx`, `frontend/src/styles.css`, tests in `frontend/src/pages/` and `frontend/src/test/bookingData.ts`.

## Tests (mapped to the spec)
Examples 1, 2, 3 and cases 5 to 8: `test_booking_status.py`, `test_tracking_events.py`, `test_booking_service.py`. Case 9: `test_advance_booking_command.py`. Case 10: `test_tracking_admin.py`. Example 4 and cases 11 to 13: `test_tracking_api.py`, `test_booking_api.py`. Case 16 (schema): `test_openapi_schema.py`. Cases 14 and 15: front-end `BookingConfirmedScreen.test.tsx`.

## Decisions relied on
See the decision rows dated 2026-12-01 in `docs/decisions.md` (Option A, one shared function, source and account fields, event fields and limits, API shape, internal fields, front-end timeline).

## Departures from the plan
- The admin form checks the change with `check_change` (a small function added to `booking_service.py`), so the form and `record_event` give the same message.
- `BookingConfirmedPage` now reads the bill of lading for every booking that is not cancelled (it used to read it only for `booked`), because the pickup date is shown at every tracking status.
- `BookingStatus` labels are shown by `statusLabel` in `frontend/src/confirmation/format.ts`.
