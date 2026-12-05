# Slice 10 plan: Carrier tracking updates

A record, not an approval gate. Departures are written at the bottom.

## Steps
1. Spec drafted; decisions D-021 to D-026 logged in `docs/decisions.md`.
2. Tests first: `test_carrier_signature.py` (signing helper, secrets parsing: cases 13 and 15), `test_carrier_updates_api.py` (cases 1 to 11), `test_simulate_carrier_update_command.py` (case 14), additions to `test_openapi_schema.py` (case 12), model constraint in `test_models.py`.
3. Model: `TrackingEvent.external_id` plus a uniqueness rule per booking when it is set (migration 0009); `record_event` takes `external_id`.
4. `quotes/carrier_webhooks.py`: `parse_secrets`, `sign`, `verify`, `signed_headers`.
5. `CarrierUpdateView` (no authentication class, `AllowAny`, its own signature check), serializers, URL, settings (`CARRIER_WEBHOOK_SECRETS`, tolerance 300), `.env.example`.
6. The simulator command.
7. Regenerate the schema and `schema.d.ts`; run everything; mutation checks (skip the signature, skip the timestamp window, skip the carrier match, drop the duplicate check, record before checking the step); run the real app with a signed request through Vite and from the command.
8. README, decisions, spec status; commit after Graham approves the message and file list; Graham pushes; clean-clone check.

## Files
`quotes/models.py`, `quotes/migrations/0009_*.py`, `quotes/booking_service.py`, `quotes/carrier_webhooks.py` (new), `quotes/serializers.py`, `quotes/views.py`, `quotes/urls.py`, `quotes/management/commands/simulate_carrier_update.py` (new), `freight_quote_clone/settings.py`, `.env.example`, tests, `docs/openapi.yaml`, `frontend/src/api/schema.d.ts`, `README.md`, `docs/decisions.md`, this spec and plan.

## Decisions relied on
D-007 and D-008 (records not visible to the caller are a 404), D-013 (no rate limiting), the existing transition table, and the new D-021 to D-026.

## Departures from the plan
- The enum name `TrackingEventStatusEnum` is kept for both the event and the carrier update with an `ENUM_NAME_OVERRIDES` entry (`quotes.models.TRACKING_STATUSES`); without it the generator invented a hash-like name.
- A repeat is recognised twice: before anything is attempted, and again if `record_event` refuses or hits the uniqueness rule, because two copies of one update can arrive together and the second then finds its step already taken. A mutation check showed the first was untested; a test now covers it.
- Extra files not in the first list: `quotes/schema_serializers.py` (the 401 description) and the tests for the OpenAPI schema (21 operations; the carrier operation is open but lists a 401).
- Run through the real app: a request signed with `openssl` (not our helper) was accepted, and the repeat, wrong secret, other carrier, old timestamp and skipped step each answered as specified; the status badge on My shipments moved from Booked to Picked up after a simulated update (screenshots 1 and 2).
