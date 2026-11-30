# Slice 5 backend change 5: OpenAPI schema for the typed front-end client

Status: APPROVED by Graham 2026-11-29 and built. Decisions: the schema location ("I agree with decision 1"), the pinned dependency ("i agree with decision 4a"), the stale-file test ("i agree with doing this test"), "i approve all 8" (describing serializers for the booking and cancel bodies, no Swagger or Redoc page for now, the cases and definition of done, leaving the schema endpoint out of its own document, a real title and version, a boundary check in Case 4, declared 400 and 409 error responses, corrected success status codes), "i approve keeping serializers in their own file", "i approve the plan", and on the three questions raised while revising: "1. I approve of the title", "2. i approve" (describing the quotes action), "3. i approve" (Cases 7 and 8). Every expected value is a fact of today's code, not a new rule.

## Goal
The front end should read the API's shapes from one machine-made description of the API (an OpenAPI schema), so it cannot invent field names or fall out of step with the back end (Graham, decision 16: "i agree with your decision to prevent drift"). The back end produces the schema; the front end turns it into TypeScript types.

## What the agent found when it tried drf-spectacular (2026-11-25 and 2026-11-29, on a throwaway copy; nothing was changed in the repo)
- It installed and generated a schema for all 12 paths and 14 operations (listed in Case 2) with Django 6.0.5 and DRF 3.17.1. The schema is OpenAPI 3.0.3.
- It reported three errors, "unable to guess serializer", for the three plain views `class-preview`, `limits` and `price-preview`, and one warning: two enums share a name (`DestinationLocationTypeEnum`).
- For actions whose bodies are checked by hand it showed the wrong shapes, because it reads declarations and not the logic inside a view, and falls back to the viewset's default serializer:
  - `POST /api/quotes/{id}/bookings/`: request shown as a `Quote`, response shown as a `Quote` with status 200 (the code returns a booking with 201).
  - `POST /api/bookings/{id}/cancel/`: request shown as a `Booking` (the real body is `{"reason": ...}`).
  - `GET /api/bookings/{id}/bill-of-lading/` and `GET /api/bookings/{id}/labels/`: responses shown as a `Booking`.
  - NEW: `GET` and `POST /api/quote-requests/{id}/quotes/`: both shown as a `QuoteRequest`, and the POST shown with a request body and status 200. The code returns `{"quotes": [...]}` (a list of quotes), the POST takes no body, and it returns 201.
- Only success responses are declared; no 400, 404, 409 or 503.
- The schema's `info` block has a blank title and version `0.0.0`.
- So the tool works, but the schema is only trustworthy after the descriptions below are added.

## Rules
- **Dependency:** add `drf-spectacular` to `requirements.txt`, pinned to an exact version (the trial used 0.30.0; the agent re-checks the current release before pinning and tells Graham if it differs).
- **Schema file:** a generated schema is committed as `docs/openapi.yaml` and is what the front end reads. The command to regenerate it is `python manage.py spectacular --file docs/openapi.yaml`. A test fails if the committed file differs from a fresh one, so the file cannot go stale.
- **Schema endpoint:** `GET /api/schema/` returns the schema; no authentication (as for the other Slice 5 endpoints). It is left out of the schema it serves (`SERVE_INCLUDE_SCHEMA` is `False`). No Swagger or Redoc page for now.
- **Title and version:** the schema's `info` block gets a title and a version. Title `Freight Quote Clone API`, version `1.0.0` (approved).
- **No behaviour change:** requests, responses, status codes and messages of every existing endpoint stay exactly as they are. The additions only describe them.
- **Success status codes declared as the code returns them:** 201 for `POST /api/quote-requests/`, `POST /api/quote-requests/{id}/quotes/` and `POST /api/quotes/{id}/bookings/`; 200 for every other operation.
- **Descriptions added** (`extend_schema` on the views, plus serializers that exist only to describe a body):
  - `POST /api/quotes/{id}/bookings/`: request is `shipper_contact` and `receiver_contact` (each `name` up to 100 characters, `phone`, `email`, all required) and optional `special_instructions` (up to 500 characters); response 201 is a booking.
  - `POST /api/bookings/{id}/cancel/`: request is `reason` (required, up to 200 characters); response 200 is a booking.
  - `GET /api/bookings/{id}/bill-of-lading/`: response is the bill of lading (the keys listed in Case 3), not a booking.
  - `GET /api/bookings/{id}/labels/`: response is `{"labels": [...]}` with the label fields built by `build_labels`.
  - `POST /api/class-preview/`, `GET /api/limits/`, `POST /api/price-preview/`: their request and response shapes (the first and third already have serializers; `limits` gets a describing serializer).
  - NEW: `GET` and `POST /api/quote-requests/{id}/quotes/`: response `{"quotes": [...]}` where each item is a quote; the POST has no request body.
- **Error responses declared (the ones the code already returns):**
  - 404 `{"detail": "..."}` on every operation with an `{id}` in the path.
  - 400 with field errors on: `POST /api/quote-requests/`, `POST /api/quote-requests/{id}/quotes/` (pickup date), `POST /api/quotes/{id}/bookings/`, `POST /api/bookings/{id}/cancel/`, `POST /api/class-preview/`, `POST /api/price-preview/`. The body is an object keyed by field name; a value is a list of messages, or for a contact an object keyed by the contact's field names (for example `{"shipper_contact": {"phone": ["Enter a phone number."]}}`), or a `non_field_errors` list.
  - 409 `{"detail": "..."}` on `POST /api/quotes/{id}/bookings/`, `POST /api/bookings/{id}/cancel/` and `GET /api/bookings/{id}/labels/` (a cancelled booking).
  - 503 `{"detail": "..."}` on `POST /api/quote-requests/{id}/quotes/` and `POST /api/price-preview/` (no current tariff version).
- **Limits in the description:** the maximum lengths in the booking and cancel descriptions are read from the constants validation uses (`NAME_MAX_LENGTH`, `INSTRUCTIONS_MAX_LENGTH`, `CANCEL_REASON_MAX_LENGTH`), so the schema cannot disagree with the rules.
- **Enum name clash:** resolved with the library's `ENUM_NAME_OVERRIDES` setting, so the schema has one `LocationType` enum, not two copies.
- **Describing serializers are not used for validation.** Validation stays where it is (`quotes/contacts.py`). To keep them from drifting, Case 4 posts what the schema says is required, removes each required field in turn, and checks the limits.

## Worked examples (approved; structural, no money or dates)
### Case 1: the schema is clean
Generating the schema produces no errors and no warnings (the test calls the generator and fails on either).
### Case 2: every operation is present, none extra
The schema has exactly these 14 operations: `GET` and `POST /api/quote-requests/`; `GET /api/quote-requests/{id}/`; `GET` and `POST /api/quote-requests/{id}/quotes/`; `GET /api/quotes/{id}/`; `POST /api/quotes/{id}/bookings/`; `GET /api/bookings/{id}/`; `GET /api/bookings/{id}/bill-of-lading/`; `GET /api/bookings/{id}/labels/`; `POST /api/bookings/{id}/cancel/`; `POST /api/class-preview/`; `GET /api/limits/`; `POST /api/price-preview/`. `GET /api/schema/` itself is not in the schema.
### Case 3: the bodies are the real ones
- The booking request lists `shipper_contact`, `receiver_contact` and `special_instructions`; the two contacts each require `name`, `phone` and `email`; `name` has maximum length 100 and `special_instructions` 500.
- The cancel request requires `reason` with maximum length 200.
- The bill of lading response has these top-level keys: `number`, `booking_date`, `pickup_date`, `carrier`, `shipper`, `consignee`, `units`, `total_weight_lb`, `accessorials`, `special_instructions`.
- A label has these keys: `booking_number`, `unit_number`, `total_units`, `barcode`, `unit_type`, `weight_lb`, `freight_class`, `commodity_description`, `shipper_name`, `shipper_city`, `shipper_state`, `consignee_name`, `consignee_city`, `consignee_state` (and any further key `build_labels` returns today; the test compares against its output, so the list is checked, not retyped).
- `price-preview` returns `note` and `prices`; each price has `carrier`, `total`, `transit_days` and `line_items`.
- NEW: the quotes action returns an object with one key, `quotes`, a list of quotes, and its POST has no request body.
### Case 4: the description matches the checking
- For a booking request that has everything the schema marks required, the API returns 201. Removing any one required field returns 400 naming that field. The same for the cancel request.
- The maximum lengths in the schema equal the three constants. A value exactly at each limit is accepted (the name and special instructions in a booking, the reason in a cancel) and a value one character over returns 400.
### Case 5: the committed file is current
`docs/openapi.yaml` equals a freshly generated schema, byte for byte, line endings aside (a Windows checkout may turn the file's LF into CRLF, and that must not fail the test). The agent ran the generator six times, once from another folder, and every output was identical.
### Case 6: the endpoint and the document's identity
`GET /api/schema/` returns 200 and an OpenAPI 3 document; any method other than GET returns 405; no sign-in is needed. The document has the agreed title and version and does not contain the `/api/schema/` path.
### Case 7: declared success codes are the real ones
For each of the 14 operations, one real request returns the status code the schema declares for it (201 for the three create operations, 200 for the rest).
### Case 8: declared errors are the real ones
For each of these real failures, the schema declares that status for that operation: 404 on an unknown id for each operation with an `{id}`; 400 for an empty body on each of the five POST operations that take a body (`POST /api/quote-requests/`, `POST /api/quotes/{id}/bookings/`, `POST /api/bookings/{id}/cancel/`, `POST /api/class-preview/`, `POST /api/price-preview/`) and 400 for quote creation with a pickup date the code rejects (as the existing quote API test does); 409 for booking a quote that cannot be booked, cancelling a cancelled booking and asking for labels of a cancelled booking (the existing booking API tests trigger each); 503 for quote creation and price preview with no current tariff version. The test triggers each failure and checks the schema, so a failure the code returns but the schema omits fails the test. The 404, 409 and 503 bodies are `{"detail": ...}`.
### Case 9: nothing else moved
The existing 399 tests pass unchanged.

## Definition of done
Done when `python manage.py test`, `ruff check .` and `ruff format --check .` pass; tests exist and pass for Cases 1 to 8; the existing 399 tests pass unchanged; `docs/openapi.yaml` is committed; the README Endpoints table gains `GET /api/schema/` and a short "regenerate the schema" note; and decisions are logged in `docs/decisions.md`.

## Decisions for the front-end skeleton (recorded here, built later, not part of this backend change)
- The front end generates its types with `openapi-typescript`, reading `docs/openapi.yaml` (Graham: "I agree with your suggestion to use a generator script in the front end and to use openapi-typescript").
- Requests use `openapi-fetch`, pinned to one exact version, and only `frontend/src/api/client.ts` imports it (Graham: "I choose option 1 together with the single-file rule"). `openapi-fetch` is in maintenance mode (no future updates, per its maintainers' December 2025 announcement), which is why the single-file rule keeps a later switch to a wrapper of our own cheap.

## Out of scope
Generating the TypeScript types (the first step of the front-end skeleton, which reads `docs/openapi.yaml`); a Swagger or Redoc page; authentication; schema versioning.

## Known looseness (not a decision; for Graham to say whether to tighten)
The `carrier` field on quotes and bookings and the two contact fields on a booking are built by method fields in `quotes/serializers.py` that return a plain dictionary, so the schema calls them "an object with any keys" and the front end's types will not know their `name`, `phone`, `code` and so on. Fixing it means adding a describing decorator above those four methods in `serializers.py`, which is a change to a file this slice otherwise leaves untouched. It was left out because it was not in the approved scope.
