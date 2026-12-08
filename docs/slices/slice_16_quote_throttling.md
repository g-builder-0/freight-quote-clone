# Slice 16: Rate limits on quoting

Status: Built (2026-12-07). Approved by Graham; chosen from the agent's menu ("Quote throttling"). Built in a separate copy beside Slice 15 (saved contacts); the two are merged afterwards.

## Goal
One shipper, or one script, cannot make the quote engine write or calculate without limit. A limited request gets a clear answer saying how long to wait, and the form shows it in plain words.

## In scope
- Throttles (DRF `ScopedRateThrottle`, D-061 to D-065) on four endpoints, with rates in settings.
- A 429 answer with a `Retry-After` header and a message (D-063), described in the OpenAPI schema.
- Front end: the "Get quotes" button shows the message when either of its two steps is limited (D-066).
- A README section with the limits and their three limitations (memory cache, proxy address, no sign-in limit).

## Out of scope
- Limiting sign-in, registration, booking, cancelling, reads or the carrier webhook (D-061). Sign-in is the better next candidate and is a slice of its own.
- A shared cache, proxy configuration, per-plan limits, an admin screen, a live countdown, automatic retry.

## Rules
- Scope `quotes-write` (20 a minute): `POST /api/quote-requests/` and `POST /api/quote-requests/<id>/quotes/` share it. Scope `previews` (120 a minute): `POST /api/class-preview/` and `POST /api/price-preview/` share it.
- Counted per signed-in account; a signed-out caller (previews only) is counted by client address. One account's count never affects another's.
- Limited requests answer 429 `{"detail": "You are sending requests too fast. Try again in N seconds."}` with `Retry-After: N` (N a whole number of seconds, at least 1).
- A limited request does nothing else: no row is written. Requests that fail validation (400) still count.
- Order of checks: sign-in (401) first, then the throttle (429), then validation (400) and the rest.

## Worked examples
Drafted by the agent from the rules; Graham to confirm or change.

1. Anne creates 20 quote requests in one minute; the 21st is a 429 with `Retry-After` of a few seconds, and no 21st row exists.
2. Anne is limited. Ben, signed in, creates a request: 201.
3. Anne creates 10 quote requests and calls the quotes endpoint 10 times; the next call to either is limited (one shared count of 20).
4. After the minute passes Anne can create again.
5. The 121st price preview in a minute is a 429; the class preview is limited at the same moment (shared count).
6. A signed-out visitor posts 120 price previews from one address, then gets a 429; another address is not affected.
7. Anne reads her list of quote requests and her bookings while limited: both answer normally.
8. Signed out and limited-in-principle: `POST /api/quote-requests/` signed out is 401, never 429.
9. On the page, a limited Get quotes shows "You are sending requests too fast. Try again in 12 seconds." and the form is still filled in; after waiting, pressing it again works.

## Numbered cases (each becomes a test)
Back end (tests set small rates so a test needs only a few requests, and clear the counts between tests):
1. The 21st write of a minute is 429 for each of the two writing endpoints and the two share one count.
2. Previews: the class preview and the price preview share a count and are limited together.
3. 429 has `Retry-After` as a whole number of seconds, at least 1, and the `detail` message with the same number.
4. A limited write creates no row (quote requests, quotes, line items).
5. Per account: Anne limited does not limit Ben.
6. Signed-out previews are counted by client address; two addresses are counted separately.
7. Reads, booking, cancel, limits, sign-in endpoints and the carrier webhook are never 429, however many requests.
8. Order: signed out on a writing endpoint is 401, not 429; a malformed body counts toward the limit and is 400 until the limit is hit.
9. After the window passes (patched clock) requests succeed again.
10. The rates come from settings (changing the setting changes the limit).
11. The whole existing test suite still passes with the real rates (the test settings do not hide a limit that existing tests would hit).
12. OpenAPI: the 429 response and the `Retry-After` header on the four endpoints; `docs/openapi.yaml` and `schema.d.ts` regenerated.
Front end:
13. A 429 from the quote-request step shows the message with the seconds and keeps the form, the draft and an enabled button.
14. A 429 from the quotes step (after the request was saved) shows the same message; pressing the button again does not save a second request (the existing guard for a failed step 2 is kept).
15. A 429 without a readable `Retry-After` shows "Try again in a moment." instead of a number.
16. A limited preview behaves exactly like any other failed preview.
17. Other failures (400, 503, network) still show their existing messages.

## Definition of done
Back-end and front-end checks pass (`manage.py test`, `ruff check`, `ruff format --check`, `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`); `docs/openapi.yaml` and `schema.d.ts` current; mutation checks (limit per IP only, scope not shared, no `Retry-After`, a limited write still saves a row, a read endpoint limited, wrong seconds, the throttle before sign-in, front end ignoring 429) all caught; the real app run by lowering the rates and pressing Get quotes repeatedly, with screenshots at desktop and phone width; the README updated; a fresh clone passes everything.

## Departures from the plan
- The tests set small rates with `override_settings(REST_FRAMEWORK=...)` and the throttle reads `api_settings.DEFAULT_THROTTLE_RATES` live. DRF's own `THROTTLE_RATES` class attribute is read once at import, so patching it would not work. (Not a numbered decision; no behaviour changes.)
- The cache is cleared in `SignedInAPITestCase._pre_setup` instead of a global hook. The test database rolls back, so user ids repeat and the shared memory cache leaked counts between tests (124 failures before the fix).
- Finding: DRF 3.17 already rounds the wait up and sets `Retry-After`, so the handler only replaces the message. The first version of the handler repeated that work, and mutations that removed it were not caught (equivalent mutants), so it was simplified.
- Added a `wait()` fallback: DRF returns nothing when the rate is lowered below the history, which would give no header; the fallback is the full window (60 s), with a test.
- The wording uses the singular for one second ("Try again in 1 second.").
- Checked by 22 mutations (15 back end, 7 front end); all are caught.

