# Slice 5 front end, screen 3: the booking screen (spec)

Status: APPROVED 2026-11-30 ("i approve": questions 1 to 6, the cases, the messages, the definition of done and the plan). Backend change 3 is committed. Built and checked (65 front-end tests, 429 backend tests, mutation checks, screenshots); waiting for Graham to run the checks and commit. It depends on backend change 3 (`slice_05_booked_quotes_bookable.md`), which is built and committed first. Nothing is built.

## Goal
The shipper books the quote they chose: gives the shipper and receiver contacts and any special instructions, presses one button, and gets a booking. It replaces the stand-in page at `/quotes/:id/book`. It creates a booking (`POST /api/quotes/{id}/bookings/`) and moves on to the confirmation screen (screen 4, built later).

## Decided earlier (Graham; see `docs/decisions.md`)
- Contacts are asked only at booking. Each contact (shipper and receiver) needs a name, a phone and an email; Graham's reason: "it provides a backup contact method if one of them fails or is entered incorrectly".
- Style A, plain language, wording shown to Graham first; no authentication for now (a quote's number is the only key; known limitation).

## Facts from the API (checked 2026-11-30 against `docs/openapi.yaml` and the code)
- `GET /api/quotes/{id}/` returns the quote (fields as in screen 2's spec, including `quote_request`, `bookable` and `not_bookable_reason`); 404 for an unknown quote. `GET /api/quote-requests/{id}/` returns the saved request (route, pickup date, items). The request's number is only known from the quote, so the two reads are made one after the other.
- `POST /api/quotes/{id}/bookings/` takes `shipper_contact` and `receiver_contact` (each `name`, `phone`, `email`) and an optional `special_instructions`. Order of answers: 404 (unknown quote), 400 (bad body), 409 (state conflict), 201 (the booking, with `id` and `booking_number` such as `BK-000001`).
- A 400 body is keyed by field; for a contact it is an object keyed by the contact's field names, for example `{"shipper_contact": {"phone": ["Enter a 10-digit US phone number, for example 972-555-0142."]}}`. The messages are: "Enter a name.", "A name can be at most 100 characters.", "Enter a phone number.", "Enter a 10-digit US phone number, for example 972-555-0142.", "Enter an email address.", "Enter a valid email address.", and for the instructions "Special instructions can be at most 500 characters.". The phone is stored as `NNN-NNN-NNNN`.
- A 409 carries `{"detail": "<plain words>"}`: this quote has already been booked, this quote request already has an active booking, or one of the four reasons a quote cannot be booked (with backend change 3 the quote's `not_bookable_reason` uses the same words).
- `GET /api/limits/` gives the instructions limit (`text.special_instructions_max`, 500 today). The name limit (100) is not in it, so the screen never writes the number 100 and lets the API judge a long name.

## Decided by Graham on 2026-11-30 (his words)
- **One step or two (Q1).** One screen: the quote summary above the contact form and one button, "Book for $221.76" (the quote's total). A mistake can be undone by cancelling on screen 4. Graham: "i agree with option A".
- **When the quote cannot be booked (Q2).** Checked at both moments. On opening, a quote whose `bookable` is false shows its reason and "Get new quotes", with no form. On a 409 after pressing Book, everything typed stays and the API's message shows above the form; the screen then reads the quote again: if it is now unbookable it offers "Get new quotes" (the form refilled from the request, as on screen 2), and if it is still bookable it offers "Back to quotes". No decision rests on the wording of a message. Graham: "i choose option A".
- **Booked quotes (Q3).** Fixed in the API first so `bookable` is false, with a reason, for a booked quote and for its siblings; screen 2 then dims those cards with the reason. Graham: "i support option B" (backend change 3).
- **Who checks the contacts (Q4).** The screen only checks that each field is filled in and that the instructions are within the limit from `/api/limits/`. The API judges the phone and email format and the length of a name, and its message appears under the right field with the typed values kept. One source of truth for the rules. Graham: "i support option A".
- **What the shipper sees about the quote (Q5).** A compact summary: carrier and total, the delivery date with "N days", the expiry (the card wording from screen 2), the route (city, state, ZIP), the pickup date and the items line ("1 pallet, 200 lb"). The price breakdown stays in screen 2's pop-up. Graham: "i agree with option A".
- **After a successful booking (Q6).** The screen goes to `/bookings/:id` and replaces the booking screen in the browser history, so Back from the confirmation lands on the quotes, where the booked quote is dimmed with its reason. Graham: "i choose A".

## Messages (new; for Graham to approve before the build)
- Loading: "Loading your quote…"
- Load fails: "We could not load your quote. Please try again." with "Try again".
- No such quote: "We could not find this quote." with "Start a new quote" (a blank form).
- Booking fails for a reason that is not the shipper's (network or server problem; nothing is shown that is technical): "We could not book this quote. Please try again." The typed values stay and the button works again.
- Field messages are the API's own words (see the facts above); the screen's own "filled in" checks use the same words: "Enter a name.", "Enter a phone number.", "Enter an email address.", and for the instructions "Special instructions can be at most {limit} characters." with the limit read from `/api/limits/`.
- Buttons: "Book for $221.76" (the quote's total), "Booking…" while waiting, "Back to quotes", "Get new quotes".

## Cases (each becomes a test with a fake `fetch`, unless marked manual)
1. **Opening the screen:** "Loading your quote…", then the summary and the form; the calls made are the quote and then its request, and nothing is created.
2. **Summary:** carrier and total, delivery date with "N days", the expiry ("Expires Nov 19"; "Expires today" on the day), route, pickup date and items line; no price breakdown and no street addresses.
3. **Form:** a shipper section and a receiver section (name, phone, email each, every field with a visible label) and a special instructions box with a counter ("0 of 500"), the limit read from the limits call (a test uses a different limit to show it is not written into the screen); the button reads "Book for" and the quote's total.
4. **Filled-in checks:** pressing Book with an empty name, phone or email (either contact) shows "Enter a name.", "Enter a phone number." or "Enter an email address." under the field and sends nothing; instructions over the limit show the instructions message; a value of only spaces counts as empty.
5. **Sending:** the body has both contacts (trimmed) and the instructions only when they are not empty; one click sends one request even if the button is clicked twice; the button reads "Booking…" while waiting. The test uses the Slice 3 contacts: Dana Whitfield, 972-555-0142, dana.whitfield@example.com (shipper) and Marcus Bell, 404-555-0178, marcus.bell@example.com (receiver).
6. **Success:** the screen goes to `/bookings/:id` with the booking's id, replacing the booking screen in the history: Back from the confirmation lands on the quotes screen, not the booking form.
7. **The API refuses the contacts (400):** each message from the API's body appears under its own field (shipper, receiver, instructions), the typed values stay, and nothing technical is shown; the examples are the API's real bodies from `slice_05_contacts_change.md` Case 5 (5g and 5h among them).
8. **The quote stopped being bookable (409):** the typed values stay, the API's message shows above the form, the quote is read again; if it is now unbookable the screen offers "Get new quotes" (the form refilled from the request); if it is still bookable it offers "Back to quotes".
9. **Opening a quote that cannot be booked:** its reason shows with "Get new quotes" and "Back to quotes"; there is no form and no Book button.
10. **Other booking failures:** a network failure or a 500 shows "We could not book this quote. Please try again.", keeps every typed value, and pressing Book again sends the request again (once).
11. **Page problems:** the load fails or the quote does not exist: the two messages and actions above.
12. **Keyboard and labels:** every field has a visible label tied to it; a field's message is tied to the field (`aria-describedby`); the buttons are reachable from the keyboard; "Back to quotes" goes to `/requests/:id/quotes` for the quote's request.
13. **The stand-in confirmation:** `/bookings/:id` shows "Booked" with the booking number read from `GET /api/bookings/{id}/` (for example `BK-000001`), or the load-failed message; the real screen is screen 4.
14. **Screenshots (manual):** the screen filled in, the screen with field messages, a quote that cannot be booked, and the booking-failed message, at phone and desktop widths, added to `docs/screenshots/` and listed in its README.
15. **Nothing else breaks:** `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass; the back-end suite and ruff still pass.

## Definition of done
Backend change 3 committed first. Cases 1 to 13 and 15 pass; case 14 shown to Graham and approved; the messages approved by Graham before the build; decisions rows written; README updated.

## Consequences Graham should know about
- If the answer to a booking is lost on the way (the booking is made but the screen never hears), pressing Book again gets a 409, and the quote now reads "This quote has already been booked." The screen offers "Get new quotes" and "Back to quotes"; it cannot send the shipper to their booking, because the API has no way to find a booking from its quote. Showing the booking number on the quote would fix this (a later change, not planned here).
- The name limit (100) is not in `/api/limits/`, so a name that is too long is only caught after Book is pressed.

## Out of scope
The confirmation screen, the bill of lading, labels and cancelling (screen 4); editing contacts after booking; saving contacts for next time; address-book features; authentication.
