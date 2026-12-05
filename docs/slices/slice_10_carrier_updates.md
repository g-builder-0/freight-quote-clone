# Slice 10: Carrier tracking updates (webhook)

Status: Built, awaiting Graham's approval to commit (2026-12-04). Built by the agent from Graham's request ("let's proceed with the webhooks"). Graham chose webhooks and asked why each carrier has its own secret and why the timestamp is signed (answered in chat). He did not choose between the options for how the carrier proves who it is, how the booking is named, or how repeats are handled, so those are marked "Assumed": the agent's recommended defaults, open to change before anything is committed.

## Goal
A carrier's system can tell us that a booking was picked up, is in transit or was delivered, and the booking's status and tracking history change without staff typing anything. Today only staff can record these (the admin screen, or `advance_booking`). The badges on "My shipments" and the events on the confirmation page then move by themselves.

## In scope
- `POST /api/carrier-updates/`: a public address (no sign-in, no session, no CSRF token) that checks its own signature.
- Signature (Assumed): the carrier sends three headers. `X-Carrier` is its code (`cheap`, `mid`, `fast`); `X-Timestamp` is the Unix time in seconds; `X-Signature` is the hex HMAC-SHA256, made with that carrier's secret, of the text `<timestamp>.<raw body>`. Each carrier has its own secret (settings, from the environment), so a leaked secret affects one carrier and one carrier cannot send updates for another's bookings.
- Replay limit: a request whose timestamp is more than 5 minutes from our clock (either way) is refused, so a captured request cannot be sent again later.
- Body (JSON): `event_id` (the carrier's own id for this update, up to 100 characters), `booking_number` (Assumed: ours, e.g. `BK-000123`), `status` (`picked_up`, `in_transit` or `delivered`: Assumed: our own names), `occurred_at` (date and time with a time zone), optional `location` (100) and `note` (200).
- Assumed: a repeat of an `event_id` already recorded for that booking answers 200 and records nothing new; a step the booking cannot take answers 409 and records nothing.
- The update is recorded with the same `record_event` every other way uses, with source `api`, so the transition rules stay in one place.
- A command `simulate_carrier_update` that signs and sends an update to a running server, standing in for a carrier in demos (as `advance_booking` stands in for staff).

## Out of scope
- Real carrier formats and status codes (a later slice would map them per carrier), carrier-side registration, rotating secrets without a restart, rate limiting (D-013), a log of every message received, and any front-end change (the screens already read the booking's status and events).
- Cancellation or any status other than the three tracking statuses.

## Worked examples
Drafted by the agent from the domain rules. Graham to confirm or change.

1. `mid` signs `{"event_id":"E1","booking_number":"BK-000001","status":"picked_up","occurred_at":"2026-12-07T15:00:00Z","location":"Allen, TX"}` with its secret and the current time. Answer 201, `duplicate` false. The booking is now picked up and has one event.
2. The same message is sent again (a retry). Answer 200, `duplicate` true. Still one event.
3. `mid` sends `delivered` for a booking that is only `booked`. Answer 409 ("A booking that is booked cannot change to delivered"). Nothing recorded; the same `event_id` can be used again once the booking is ready for it.
4. `fast` sends an update for a booking that was made with `mid`. Answer 404, the same as for a booking number that does not exist.
5. Someone without the secret posts the same body. Answer 401 "The signature is not valid."
6. The right signature, but its timestamp is 10 minutes old: 401 "The request is too old or too new. Check the sender's clock."
7. A carrier's `occurred_at` has no time zone: 400, "Include a time zone, for example 2026-12-05T14:30:00Z."

## Numbered cases (each becomes a test)
1. A correctly signed update records one event (source `api`, the given time, location and note), changes the booking's status, and answers 201 with `booking_number`, `event_id`, `status` and `duplicate` false.
2. A missing header, an unknown carrier, a carrier with no secret configured, a wrong signature, another carrier's secret, an edited body, or a non-numeric timestamp: 401 "The signature is not valid." and nothing recorded. With no secrets configured at all, every request is 401.
3. The signature covers the timestamp: a valid signature sent with a different timestamp is 401.
4. A correct signature with a timestamp more than 300 seconds old or ahead is 401 "The request is too old or too new..."; at exactly 300 seconds it is accepted.
5. Body checks (400, each field named): not JSON, not an object, missing fields, empty or over-long `event_id`/`location`/`note`, a status that is not one of the three, `occurred_at` without a zone, more than 5 minutes in the future, or before the booking was made.
6. A booking number that does not exist, is malformed, or belongs to a booking made with another carrier: 404, one message for all three.
7. Idempotency: the same `event_id` for the same booking answers 200 `duplicate` true and records nothing, even when the other fields differ; the same `event_id` on a different booking is recorded; a race that hits the database's uniqueness rule is also answered as a duplicate.
8. A step the booking cannot take (out of order, from `booked` straight to `delivered`, after `delivered`, or on a cancelled booking): 409 with the reason, nothing recorded and the `event_id` not used up.
9. The full journey (picked up, in transit, delivered) in three signed calls: the owner's events endpoint lists three events oldest first, the booking and "My shipments" show `delivered`, and the events carry no `source` or `event_id`.
10. No cookie and no CSRF token is needed: a client that enforces CSRF checks still gets 201; a signed-in session does not change anything.
11. Only POST: GET, PUT, PATCH, DELETE are 405.
12. OpenAPI: the operation has the three header parameters, no security requirement, responses 200, 201, 400, 401, 404 and 409; `docs/openapi.yaml` and `schema.d.ts` are regenerated (21 operations).
13. `CARRIER_WEBHOOK_SECRETS` is read as `code=secret,code=secret`: blanks and entries without `=` are ignored, and a secret may contain `=`.
14. `simulate_carrier_update` sends a request whose signature the endpoint accepts, defaults the carrier to the booking's own, and says clearly when the booking or the carrier's secret does not exist; it prints the answer.
15. The signing helper is correct against a fixed example (a known secret, timestamp and body give a known signature), so carriers can check their own code against it.

## Definition of done
`python manage.py test`, `ruff check .` and `ruff format --check .` pass; `npm test`, `typecheck`, `lint` and `build` still pass (no front-end change); `docs/openapi.yaml` and `schema.d.ts` are current; the real app has been run with a signed request through the Vite proxy and from `simulate_carrier_update`, and the new status is seen on My shipments; the README says how to set the secrets and what the endpoint needs.
