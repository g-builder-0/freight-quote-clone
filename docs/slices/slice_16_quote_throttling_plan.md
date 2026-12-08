# Slice 16 plan: Rate limits on quoting

A record, not an approval gate. Departures are written at the bottom.

## Steps
1. Spec drafted; decisions D-061 to D-066 logged.
2. Back end, tests first: throttle settings (`DEFAULT_THROTTLE_RATES` for `quotes-write` and `previews`), `throttle_scope` on the four views, the 429 message and `Retry-After`; OpenAPI 429 responses; regenerate `docs/openapi.yaml` and `schema.d.ts`.
3. Test setup: DRF reads the rates when the throttle class loads, so the tests patch `ScopedRateThrottle.THROTTLE_RATES` and clear the cache before each test. The real rates must not trip any existing test, because Django's memory cache is shared by the whole test run (case 11).
4. Front end, tests first: a "throttled" result with the seconds from `Retry-After` in `api/createQuotes.ts`, and the message in the form's failure handling and `form/messages`.
5. Full checks; mutation checks (see the spec); real app run with low rates and screenshots.
6. README (limits and the three limitations), spec status; commit after Graham approves the message and file list; Graham pushes; clean-clone check.

## Files expected
Back end: `freight_quote_clone/settings.py`, `quotes/views.py`, a small `quotes/throttling.py` (new), `quotes/tests/test_throttling.py` (new), `docs/openapi.yaml`.
Front end: `api/schema.d.ts`, `api/createQuotes.ts`, the form's submit handling and messages, new test file.
Docs: `README.md`, `docs/decisions.md`, this spec and plan, screenshots.

## Decisions relied on
D-013 (rate limiting was deferred), D-021 (the webhook is signed), D-028 (the draft is kept until quotes succeed), D-061 to D-066.

## Departures from the plan
(none yet)
