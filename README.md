# Freight Quote Clone

LTL freight quote and booking API (Django REST Framework). Work in progress; the spec for each slice is in `docs/slices/`.

## Endpoints
Details, rules and worked examples are in the slice specs in `docs/slices/`.

| Method and path | Purpose |
|---|---|
| `POST /api/quote-requests/` | Create a quote request (route, items, pickup date). |
| `GET /api/quote-requests/` | List quote requests, newest first (paginated). |
| `GET /api/quote-requests/{id}/` | One quote request. |
| `POST /api/quote-requests/{id}/quotes/` | Create one quote per carrier for the request. |
| `GET /api/quote-requests/{id}/quotes/` | Every quote made for the request. |
| `GET /api/quotes/{id}/` | One quote with its line items. |
| `POST /api/quotes/{id}/bookings/` | Book a quote (shipper and receiver contacts, optional instructions). |
| `GET /api/bookings/` | Your bookings, newest first (paginated, 20 to a page), as short summaries (each names the quote request it came from, for "Book again"); filter with `?status=booked` (or `picked_up`, `in_transit`, `delivered`, `cancelled`), `?search=` (words: booking number, city or carrier) and `?pickup_from=` / `?pickup_to=` (days, `YYYY-MM-DD`; Slice 14). |
| `GET /api/bookings/{id}/` | One booking, with its tracking events. |
| `GET /api/bookings/{id}/bill-of-lading/` | The bill of lading snapshot. |
| `GET /api/bookings/{id}/labels/` | Pallet labels, one per unit (409 if cancelled). |
| `GET /api/bookings/{id}/events/` | Tracking events (picked up, in transit, delivered), oldest first. Read-only for shippers. |
| `POST /api/carrier-updates/` | A carrier reports picked up, in transit or delivered for a booking (Slice 10). Public, but signed with the carrier's secret; see below. |
| `POST /api/bookings/{id}/cancel/` | Cancel a booking with a reason. |
| `GET/POST /api/saved-contacts/`, `GET/PUT/PATCH/DELETE /api/saved-contacts/{id}/` | The signed-in shipper's address book: saved contacts (label, name, phone, email) for filling in a booking (Slice 15). Alphabetical by label, not paged, at most 50. |
| `POST /api/class-preview/` | Density and suggested class for one unit; saves nothing. |
| `GET /api/limits/` | The size, weight and text-length limits the API enforces, for counters and messages. |
| `POST /api/price-preview/` | One estimated price per carrier, with its line items and transit days, for a shipment; saves nothing. |
| `GET /api/schema/` | The OpenAPI description of this API (YAML by default, JSON with `?format=json`). |

## Keeping your quote form, and booking again (Slice 11)
What a shipper types into the quote form is also kept in their own browser (local storage, under their account), so a reload, a closed tab or a lost connection does not lose it. Nothing about it is sent to the server until they press Get quotes. Spec: `docs/slices/slice_11_keep_draft_and_book_again.md`.

- The draft is kept for 7 days. A pickup date that has passed is blanked and the rest is kept. A note on the form says it was kept, with a **Start over** button that blanks the form and removes the draft.
- It is removed by Start over, by **Sign out** (so the next person on a shared computer sees nothing) and when quotes have been created from it. If the session simply expires, it is kept for when they sign back in.
- What is read back is checked field by field and ignored if anything is wrong, so a damaged or old draft never stops the form opening.
- On **My shipments**, **Book again** on a row copies that shipment's route, location types, liftgate and appointment choices and items into the form with the pickup date left blank. It never copies special instructions, and it replaces a draft being typed. Its contacts are copied later, on the booking page (Slice 12, below).
- Limits: the draft is per browser (not shared between devices), and two open tabs do not sync (the last one to type wins). Screenshots: [draft kept](docs/screenshots/slice11_1_draft_restored_desktop.png), [Book again](docs/screenshots/slice11_2_book_again_desktop.png), [connection lost, details still there](docs/screenshots/slice11_3_connection_lost_desktop.png) and [phone width](docs/screenshots/slice11_4_shipments_phone.png).

## Contacts on a repeat booking (Slice 12)
After **Book again**, the booking page opens with the shipper and receiver contacts of that earlier shipment already filled in, and a note says which booking they came from. Every field can be changed. Spec: `docs/slices/slice_12_contacts_on_repeat_booking.md`.

- **What the browser keeps:** only a pointer, the id of the booking Book again was pressed on (local storage, under the account, `fqc.contactsFrom.v1.<email>`). The contacts themselves are never stored in the browser: the booking page reads that booking from the server when it opens, and the server answers 404 for a booking that is not the shipper's.
- **Why it is separate from the quote draft:** creating quotes removes the draft, but the booking page comes after that step.
- **Removed by** a completed booking, Start over (and any other "start a new quote"), Sign out, and after 7 days; kept when quotes are created and when the session simply expires. A later Book again replaces it; a damaged or old pointer is ignored and removed.
- **What is copied:** the six contact fields, and only into a form that is still empty (what the shipper has typed is never replaced). Special instructions are never copied. A normal request, with no Book again, has a blank contact form.
- **Clear contacts** (Slice 13): a button inside that note empties all six contact fields, removes the note and the pointer (so a reload stays blank) and puts the cursor in the shipper's name. Special instructions are left as typed. Spec: `docs/slices/slice_13_clear_contacts.md`; screenshots: [the button](docs/screenshots/slice13_1_clear_contacts_button_desktop.png), [phone width](docs/screenshots/slice13_2_clear_contacts_button_phone.png) and [after pressing it](docs/screenshots/slice13_3_after_clear_contacts_desktop.png).
- **If the booking cannot be read** the form stays blank, says "We could not copy the contacts from your earlier shipment. Enter them below.", and still works; a 404 also removes the pointer.
- Limits: a shipper who presses Book again, changes the whole route and books will still be offered the old contacts (the note names the old booking). There is no address book. Screenshots: [contacts copied](docs/screenshots/slice12_1_contacts_copied_desktop.png), [phone width](docs/screenshots/slice12_2_contacts_copied_phone.png), [booking could not be read](docs/screenshots/slice12_3_contacts_not_copied_desktop.png) and [no Book again, blank](docs/screenshots/slice12_4_booking_blank_desktop.png).

## Searching My shipments (Slice 14)
A shipper with many bookings can find one by what they remember. Above the list there is a search box, two pickup dates and the status filter; Search (or Enter) applies them together, and Clear filters removes them. Spec: `docs/slices/slice_14_search_shipments.md`.

- **`GET /api/bookings/?search=dallas chicago`:** up to 5 words and 100 characters. Every word must match, and a word matches a booking if it is the booking number (`BK-000012`, `bk-000012` or `12`) or is part of the origin city, the destination city or the carrier name, ignoring case. `%` and `_` are ordinary characters.
- **`pickup_from` and `pickup_to`:** whole days written `YYYY-MM-DD`, both ends included, either may be left out. A day that is not real, or a start after the end, is a 400 that names the field.
- **Together:** search, dates and status combine with AND, paging keeps them, and the order (newest booked first) does not change. Only the signed-in shipper's own bookings are ever searched.
- **Not searched:** ZIP codes, streets, contacts and special instructions. The row does not show them, and a search should never match something the shipper cannot see.
- **In the address:** the words, dates, status and page, so a reload or a shared link shows the same list. A date or status the page does not know is ignored.
- Limits: the search is a "contains" match on the shipper's own bookings with no database index. That is fine for hundreds of bookings on SQLite; at large scale it would need a trigram or full-text index (PostgreSQL). Case is ignored for plain English letters only (SQLite checked: an accented capital does not match its lowercase). There is no sorting, no carrier filter and no search as you type. Screenshots: [search and dates](docs/screenshots/slice14_1_search_desktop.png), [phone width](docs/screenshots/slice14_2_search_phone.png), [nothing matches](docs/screenshots/slice14_3_no_matches_desktop.png) and [a message from the API](docs/screenshots/slice14_4_message_desktop.png).

## Saved contacts (Slice 15)
A shipper who books for the same few people can save a contact once and choose it on any later booking, from any computer. On the booking page each contact (shipper and receiver) has a "Saved contacts" choice list, which fills that contact's three fields, and a "Save to contacts" button, which asks for a label and stores what is typed. A "My contacts" page (`/contacts`, header link) lists the entries and lets the shipper add, edit and delete them (delete asks first). Spec: `docs/slices/slice_15_saved_contacts.md`.

- **Rules:** a label is required, at most 60 characters and unique within the account ignoring case (the label is the only thing checked for duplicates). Name, phone and email follow the booking's own contact rules, and the phone is stored as `NNN-NNN-NNNN`. At most 50 entries per account; the 51st is a 400 that says so.
- **Booking keeps its own copy:** a booking stores the values it was made with. Changing or deleting a saved contact never changes a booking, and a booking does not remember which entry it came from.
- **Choosing:** replaces that one contact's three fields and nothing else (not the other contact, the instructions or the "copied from" note). If the saved contacts cannot be loaded the choice lists are left out, a short note shows, and booking still works.
- **Privacy:** saved contacts hold other people's names, phone numbers and email addresses, so they are stored on the server for the signed-in account only. Another account's entry is a 404, the same answer as for one that does not exist; signed out is a 401. The model is not in the Django admin, so staff users do not see them there.
- Limits: the 50-entry cap is checked before saving, not locked, so two requests at the same moment could pass it by one. Case is ignored for plain English letters only (SQLite checked). No addresses, search, import or sharing. Screenshots: [choice lists](docs/screenshots/slice15_1_booking_picker_desktop.png), [after choosing](docs/screenshots/slice15_2_after_choosing_desktop.png), [duplicate label](docs/screenshots/slice15_3_duplicate_label_desktop.png), [My contacts](docs/screenshots/slice15_4_contacts_page_desktop.png), [add errors](docs/screenshots/slice15_5_add_contact_errors_desktop.png), [confirm delete](docs/screenshots/slice15_6_confirm_delete_desktop.png) and [a second account](docs/screenshots/slice15_7_second_account_contacts_desktop.png); each also has a `_phone.png` version.

## Rate limits on quoting (Slice 16)
Getting quotes is the costly action, so it is limited. Spec: `docs/slices/slice_16_quote_throttling.md`.

- **Limited:** `POST /api/quote-requests/`, `POST /api/quote-requests/<id>/quotes/`, `POST /api/class-preview/` and `POST /api/price-preview/`. Reading, booking, cancelling and everything else are not limited.
- **Rates:** 20 a minute for the two quoting writes together, per account; 120 a minute for the two previews together, per account (or per address when nobody is signed in). Both are in `REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]` in `settings.py`.
- **The answer:** 429 with a `Retry-After` header (whole seconds, rounded up) and `{"detail": "You are sending requests too fast. Try again in N seconds."}`. A limited write saves nothing. Sign-in is checked first, so a signed-out write is a 401, not a 429.
- **On the page:** the message appears with the seconds; the form and the saved draft stay as they are. There is no countdown and no automatic retry: the shipper presses Get quotes again. A limited preview is treated like any other failed preview.
- Limits: the counts are kept in the server's memory cache, so they reset when the server restarts and are not shared between server processes; production needs a shared cache (Redis, say). Behind a proxy the address is the proxy's unless `NUM_PROXIES` is set, which it is not; the signed-out preview limit is therefore weak and the address can be forged with `X-Forwarded-For`. Sign-in and registration have their own limits (next section). Screenshots: [the message](docs/screenshots/slice16_1_too_fast_desktop.png), [phone width](docs/screenshots/slice16_2_too_fast_phone.png) and [after waiting](docs/screenshots/slice16_3_quotes_after_wait_desktop.png).

## Sign-in and registration limits (Slice 17)
Guessing passwords and making accounts in bulk are slowed down. Spec: `docs/slices/slice_17_sign_in_limits.md`; decisions D-067 to D-077.

- **Limited:** `POST /api/auth/login/` and `POST /api/auth/register/`. Logout and "who am I" are not.
- **Sign-in rates:** each attempt must pass four limits: 5 a minute and 30 an hour for the email being tried (anyone, from any address), and 20 a minute and 100 an hour for the client address. **Registration:** 10 an hour per address. All five are in `REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]` in `settings.py` (`login-email-minute`, `login-email-hour`, `login-address-minute`, `login-address-hour`, `register-address-hour`).
- **Every attempt counts**, successful or not, and the limits are checked before the password. While limited, even the correct password gets a 429 and nobody is signed in. A missing CSRF token is still a 403 first, and is not counted.
- **The email** is trimmed and lower-cased (the same rule as the account lookup) and hashed with SHA-256 before it is used in the cache key, so the cache never holds the address. A body with no readable email is counted by address only and answers 400 "The email or password is not right." as before.
- **The answer:** 429 with `Retry-After` (whole seconds, at least 1, the longest wait among the limits that were exceeded) and `{"detail": "Too many attempts. Try again in N seconds."}`, in minutes (rounded up) from 120 seconds on.
- **On the page:** the sign-in and create-account forms show that message, keep what was typed and keep the button usable. No countdown, no automatic retry. Screenshots: [sign-in, desktop](docs/screenshots/slice17_1_sign_in_limited_desktop.png), [phone width](docs/screenshots/slice17_2_sign_in_limited_phone.png) and [create account](docs/screenshots/slice17_3_create_account_limited_desktop.png).
- **What it does not do:**
  - **A cost (D-069):** because every attempt counts, someone who keeps sending wrong passwords for your email can keep you from signing in for as long as they keep sending. Fixing that needs more than a rate limit (an emailed unlock or a challenge).
  - **A gap (D-073):** registration still says "An account with this email already exists.", so anyone can find out which emails have accounts, only more slowly now. Hiding it needs an emailed confirmation step.
  - The Slice 16 caveats apply: counts are in the server's memory cache (lost on restart, not shared between processes; production needs Redis or similar), and the client address is forgeable with `X-Forwarded-For` because `NUM_PROXIES` is not set. The per-email limit is the one that does not depend on the address.

## Carrier tracking updates (Slice 10)
`POST /api/carrier-updates/` lets a carrier's system move a booking along without staff. It needs no sign-in; the signature is the only gate. Spec: `docs/slices/slice_10_carrier_updates.md`.

Set one secret per carrier in `.env` (see `.env.example`), as `code=secret` pairs: `CARRIER_WEBHOOK_SECRETS=cheap=...,mid=...,fast=...`. With none set, every request is refused. Restart the server after changing it.

A carrier sends three headers and a JSON body:

- `X-Carrier`: its code (`cheap`, `mid` or `fast`).
- `X-Timestamp`: Unix time in seconds. A timestamp more than 5 minutes from the server's clock is refused.
- `X-Signature`: the hex HMAC-SHA256, made with the carrier's secret, of the text `<X-Timestamp>.<the raw body>`.
- Body: `event_id` (the carrier's own id for this update), `booking_number` (for example `BK-000001`), `status` (`picked_up`, `in_transit` or `delivered`), `occurred_at` (with a time zone), and optionally `location` and `note`.

Answers: 201 recorded; 200 the same `event_id` was already recorded for that booking (nothing new, safe to retry); 400 a field problem; 401 the signature is not valid, or the timestamp is too old or too new; 404 no such booking for that carrier; 409 the booking cannot take that step (nothing recorded). A carrier can check its signing code against the known example in `quotes/tests/test_carrier_signature.py`.

To act as a carrier while developing, run the server with secrets set and use `python manage.py simulate_carrier_update BK-000001 picked_up --location "Allen, TX"` (it signs and sends the update; `--url` points it at another address, for example the Vite one). Screenshots of My shipments before and after an update: [before](docs/screenshots/slice10_1_before_update.png), [after](docs/screenshots/slice10_2_after_carrier_update.png).

## The API description (OpenAPI schema)
`docs/openapi.yaml` describes every endpoint above: its paths, request and response shapes, required fields, length limits and error responses. The front end builds its types from this file. It is generated, so do not edit it by hand. After changing anything that affects the API, regenerate it and commit it with the change:

`python manage.py spectacular --file docs/openapi.yaml`

A test fails if the committed file does not match what the code produces now.

## The front end (`frontend/`)
A React, TypeScript and Vite app that talks to the API. So far it has the quote request form: page 1 asks for the pickup and delivery details and page 2 for the items, with a suggested freight class and a price estimate that update as you type. "Get quotes" creates the quote request and its quotes and moves on to the quotes screen: the newest set of quotes in a grid by delivery date, with a details pop-up for each quote (quotes that can no longer be booked stay visible, dimmed, with the reason). "Book this quote" opens the booking screen: the quote's summary above the shipper and receiver contacts and any special instructions, and one "Book for $…" button. The API judges the phone and email format and shows its message under the field; a quote that was booked or can no longer be booked says why and offers new quotes. Every screen shows a five-step progress bar; page 1 has a short "how it works" hero, the quotes carry "Lowest price" and "Fastest" badges, carrier logos and a route graphic, and grey placeholders show while data loads (`docs/slices/slice_07_front_end_features.md`). Everything needs a signed-in account: the app opens on a sign-in screen (with a link to create an account), the header shows the signed-in email and a Sign out button, and a shipper only ever sees their own requests, quotes and bookings (`docs/slices/slice_08_accounts.md`). A booking goes to the confirmation: the booking number, carrier, pickup and delivery dates and total, with links to the bill of lading and the pallet labels (each a printable page; the labels are one 4 by 6 inch label per unit with a Code 128 barcode) a status timeline (booked, picked up, in transit, delivered) and, while the booking is still `booked`, a "Cancel booking" dialog that asks for a reason. A cancelled booking keeps its bill of lading, marked cancelled, and has no labels. The designs are in `docs/slices/slice_05_screen_1_quote_form.md`, `docs/slices/slice_05_screen_2_quotes.md`, `docs/slices/slice_05_screen_3_booking.md` and `docs/slices/slice_05_screen_4_booking_confirmed.md`; pictures of the screens are in `docs/screenshots/`.

Four of the screens, taken on 2026-12-02 from the running app (after the Slice 7 front-end features) (the rest are in [`docs/screenshots/`](docs/screenshots/)):

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/slice7_2_quotes_badges_route_desktop.png" alt="The quotes screen: step bar, route graphic, carrier logos and Lowest price and Fastest badges"><br>Quotes, with badges and route</td>
    <td width="50%"><img src="docs/screenshots/slice7_1_home_hero_desktop.png" alt="The first page: step bar and the how-it-works hero above the form"><br>Home, with the hero</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/slice7_5_confirmed_phone.png" alt="The booking confirmation on a phone, with the step bar showing Confirmed" width="300"><br>Confirmation (phone width)</td>
    <td width="50%"><img src="docs/screenshots/slice6_labels_phone.png" alt="Three pallet labels, each with a barcode" width="300"><br>Pallet labels, one per unit (phone width)</td>
  </tr>
</table>

The header's **My shipments** link (Slice 9) opens your own bookings, newest first, with a status filter and Previous and Next buttons; each row opens that booking's confirmation page. Screenshots: [desktop](docs/screenshots/slice9_1_my_shipments_desktop.png), [phone width](docs/screenshots/slice9_3_my_shipments_phone.png), [filtered](docs/screenshots/slice9_2_status_filter_desktop.png) and [no shipments yet](docs/screenshots/slice9_4_no_shipments_desktop.png).

Before the first run, create the database tables once with `python manage.py migrate`.

You need Node 22.22 or newer (Node 26 was used) and the back end running. In two terminals:

1. In the project folder: `python manage.py runserver`
2. In `frontend/`: `npm ci` (once), then `npm run dev`, and open the address it prints (normally http://localhost:5173).

The dev server forwards `/api` to Django on port 8000, so no CORS setup is needed. On Windows PowerShell, if it says scripts are disabled, type `npm.cmd` instead of `npm`.

Other commands, run in `frontend/`:
- `npm test` runs the tests.
- `npm run typecheck` checks the TypeScript, including calls to the API.
- `npm run lint` runs the linter.
- `npm run build` makes a production build.
- `npm run generate:types` rebuilds `src/api/schema.d.ts` from `docs/openapi.yaml`.

`src/api/schema.d.ts` is generated and committed, so a fresh clone builds with no extra step. Do not edit it by hand: after the API description changes, run `npm run generate:types` and commit the result. A test fails if it is out of date. Only `src/api/client.ts` uses the request library, and a test checks that too.

## Automatic checks on GitHub (Slice 18)
Every push to `master` and every pull request runs the full checks on a clean GitHub machine (`.github/workflows/ci.yml`), and the result shows on the commit. There are two jobs that run side by side:
- **Back end** (Python 3.13): `ruff check .`, `ruff format --check .`, `python manage.py makemigrations --check --dry-run` and `python manage.py test`.
- **Front end** (Node 22, in `frontend/`): `npm ci`, `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`.

These are the same commands as in the "Definition of done" in CLAUDE.md, so passing them locally and passing on GitHub should mean the same thing. To read a run from a terminal: `gh run list`, then `gh run view <id> --log-failed`. You can also start one by hand from the Actions page on GitHub ("Run workflow").

What it does not do: it deploys nothing; it runs on Linux only, while the project is developed on Windows; GitHub does not stop a merge when it fails (that needs a branch-protection setting, which is not part of the repository); and the back-end suite takes about 15 minutes. The workflow sets a throwaway `SECRET_KEY` because settings have no default and `.env` is not in the repository; it is not a secret. A test (`quotes/tests/test_ci_workflow.py`) checks that the workflow still runs every command above, with every action pinned to an exact commit, but only a real run shows that GitHub accepts the file.

## How the back-end tests are made fast (Slice 19)
Django hashes passwords slowly on purpose (PBKDF2, 1,200,000 rounds, 0.77 seconds each here), and nearly every test builds a signed-in shipper, so the 769 tests used to take about 13 minutes, nearly all of it hashing. `python manage.py test` now uses a test runner (`freight_quote_clone/test_runner.py`, named in `TEST_RUNNER`) that switches to a fast MD5 hasher for the run only, and the suite takes about 25 seconds. No flag is needed. `settings.py` sets no hasher, so the running app keeps Django's default, and `quotes/tests/test_password_hashing.py` fails if that changes; four more tests there run the real hasher end to end through the real endpoints (registering, signing in with the right and a wrong password, an unknown email, an unusable password, and an older hash being replaced by a current one). What this does not cover: the other tests do not run the production hasher, and the speed-up has only been measured with a single process (not with `--parallel`).

## Everyday touches (Slice 20)
- **Quick pickup dates.** Under the Pickup date box on the first page of the quote form, two buttons offer the next two business days ("Next business day: Thu Dec 10" and "Fri Dec 11"). Pressing one fills the box; typing any other date still works. The dates come from `GET /api/pickup-dates/`, so the business-day rule (Monday to Friday, after today on the Chicago clock) lives only in the API. If the API cannot be reached, the buttons are simply not shown.
- **Expiry wording.** Quote cards and the booking summary say "Expires today", "Expires tomorrow" or "Expires in N days" (calendar days on the shipper's clock); the details pop-up still gives the exact date and time.
- **Status colours.** On My shipments every status has its own colour pair (booked blue, picked up amber, in transit purple, delivered green, cancelled grey), each at least 4.5 to 1 contrast; a test checks this.
- Limitation: the pickup buttons offer two dates only, and holidays are not treated as non-business days.

## Quote cards and shipment rows (Slice 21)
- **Book button.** Each quote card that can be booked has a "Book" button beside it (named for the quote, for example "Book Mid, $221.76") that goes straight to the booking page. Pressing the card itself still opens the details pop-up. Cards that cannot be booked show their reason and have no button.
- **Route shown once.** The quotes page and the booking page show each end's city, state and ZIP code on the truck line. The full sentence ("Allen, TX 75002 to Dallas, TX 75201") is kept for screen readers only.
- **Items on My shipments.** Each row says what was shipped ("1 pallet, 1000 lb"). Each row of `GET /api/bookings/` has a new `items` list (type, quantity, weight of one unit) for this; the quotes page and My shipments write it with the same function.
- Limitation: the Book button always goes to the booking page; the details pop-up is still the only place to see the price breakdown first.

## Known simplifications (on purpose)
- Tariffs are invented and illustrative (3 carriers, 5 weight breaks), not real carrier rates.
- Zone factor is 1.00 + 0.10 per difference in the first ZIP digit.
- Transit days = max(1, 1 + ceil(gap/2) + carrier adjustment), business days from pickup, holidays ignored.
- One minimum charge per carrier.
- Weight-break rating-up rule is not built: 1,999 lb costs $679.66 but 2,000 lb costs $560.00 (mid carrier, class 100, same zone).
- No broker markup (the `apply_markup` seam returns the price unchanged).
- Accessorial fees ignore which end of the trip they apply to.
- No reweigh or reclassification adjustment after booking.
- Per-request quote history is unpaginated (3 quotes per click). The shipper's list (Slice 9) shows bookings only, so quote requests that were never booked, and expired quotes, have no list screen of their own; there is no choice of page size and no sorting (search and filters are in Slice 14).
- Bookings: the bill of lading has no payment terms and no PDF form; a booking cannot be edited (only cancelled, and only while `booked`); no reweigh adjustment. Tracking events (Slice 4) are recorded by staff in the Django admin screen ("Tracking events") or with `python manage.py advance_booking BK-000001 picked_up --location "Dallas, TX"`; a carrier's signed update (Slice 10) records them too. The shipper's API only lists them.
- Accounts (Slice 8): no email verification and no password reset; no limit on wrong passwords; an account cannot be edited or deleted; the sign-in is a session cookie, so the front end and the API must be served from one address (true in development through Vite, and for a normal deployment behind one host). Records that existed before accounts belong to an inactive `legacy@example.invalid` account, so no one can see them. Tracking events are recorded by staff or by a carrier's signed update (see above), never by the shipper.
- A signed-in shipper sees only their own quote requests, quotes and bookings; another account's record answers 404, the same as a record that does not exist.
- Quote form drafts and Book again (Slice 11): the draft is not shared between devices or tabs, there is one draft per account, and Book again does not copy contacts, instructions or the carrier chosen.
- Carrier updates (Slice 10): the message is our own JSON with our own status names, not any real carrier's format; the booking is named by our booking number; secrets are read once at start-up (no rotation without a restart, one secret per carrier at a time); there is no rate limit and no stored log of messages received, only the events that were accepted; a carrier cannot report a cancellation or a status other than the three tracking statuses; and the shipper's screens do not refresh themselves (a reload shows the new status).
