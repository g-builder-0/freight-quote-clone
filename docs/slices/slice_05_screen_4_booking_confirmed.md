# Slice 5 front end, screen 4: the booking confirmation, bill of lading, labels and cancelling (spec)

Status: APPROVED 2026-11-30 ("I approve": questions 1 to 7, the cases, the messages, the definition of done and the plan). Built and checked (95 front-end tests, mutation checks, print and barcode checks, screenshots); waiting for Graham to run the checks and commit.

## Goal
After booking, the shipper sees a short confirmation, can open and print the bill of lading and the pallet labels, and can cancel the booking. It replaces the stand-in page at `/bookings/:id` and adds two document pages.

## Decided earlier (Graham; see `docs/decisions.md`)
- The bill of lading shows no price; the quoted total appears on the confirmation. Pallet labels are numbered across the whole booking ("3 of 5") with the barcode `BK-<number>-<unit>-<total>`.
- Cancelling needs a reason of at most 200 characters; a cancelled quote cannot be booked again, so the shipper gets new quotes. Labels are not available for a cancelled booking.
- Style A, plain language, wording shown to Graham first; no authentication for now.

## Facts from the API (checked 2026-11-30 against `docs/openapi.yaml` and the code)
- `GET /api/bookings/{id}/` returns the booking: `id`, `booking_number`, `status` (`booked` or `cancelled`), `quote` (the quote's id), `carrier`, `confirmation_total`, `booked_at`, both contacts, `special_instructions`, `cancelled_at`, `cancel_reason`. It has no pickup or delivery date. 404 for an unknown booking.
- `GET /api/bookings/{id}/bill-of-lading/` returns the stored bill of lading (200 even when the booking is cancelled): `number`, `booking_date`, `pickup_date`, `carrier` (`code`, `name`), `shipper` and `consignee` (`name`, `phone`, `email`, `street`, `city`, `state`, `postal_code`, `location_type`), `units` (`unit_type`, `quantity`, `weight_lb`, `length_in`, `width_in`, `height_in`, `freight_class`, `commodity_description`, `nmfc_code`, `stackable`), `total_weight_lb`, `accessorials`, `special_instructions`. No price.
- `GET /api/bookings/{id}/labels/` returns `labels`, one per physical unit: `booking_number`, `unit_number`, `total_units`, `barcode`, `unit_type`, `weight_lb`, `freight_class`, `commodity_description`, shipper and consignee name, city and state, `destination_postal_code`, `carrier_name`, `pickup_date`. It returns 409 "Labels are not available for a cancelled booking." for a cancelled booking.
- `POST /api/bookings/{id}/cancel/` takes `{"reason": "..."}`. 400: "Enter a reason for cancelling." or "A reason can be at most 200 characters."; 409: "This booking is already cancelled."; 200: the cancelled booking.
- `GET /api/limits/` gives `text.cancel_reason_max` (200 today). The screen never writes the number.
- The delivery date is on the quote (`GET /api/quotes/{id}/`, `estimated_delivery_date`, and `quote_request` for "Get new quotes"), reached from the booking's `quote`.

## Decided by Graham on 2026-11-30 (his words)
- **The confirmation page (Q1).** A short page: "Booked", the booking number and the key facts, with links to the bill of lading and the pallet labels and a "Cancel booking" link; the documents open as their own pages. Graham: "I agree with option A. Shipper should have access to these documents via links but the page doesn't need to be cluttered".
- **Cancelling (Q2).** "Cancel booking" opens a dialog that says it cannot be undone, with a required reason box and a counter, and the buttons "Keep booking" and "Cancel booking". After it the page shows "Cancelled" with the reason and "Get new quotes". Graham: "i choose option A".
- **Label size (Q3).** One 4 by 6 inch label per printed page, the standard shipping-label size; on screen the labels stack as 4 by 6 cards. Graham: "option A. Best to go with the standard size".
- **Barcode (Q4).** The `jsbarcode` library draws a Code 128 barcode (SVG) from the label's `barcode` string, with the string printed under it. Graham: "option A".
- **After cancelling (Q5).** The bill of lading stays available with a "Cancelled. Do not ship on this document." banner; the labels link is replaced by "No labels for a cancelled booking." Graham: "ok option A it is" (after asking whether it was too confusing; the labels line was shortened).
- **Dates (Q6).** The confirmation shows the pickup date (from the bill of lading) and the estimated delivery (from the quote); if either cannot be loaded the page still shows the booking and says "Date unavailable" in its place. Graham: "option A".
- **Bill of lading page (Q7).** A letter-size printable page laid out like a real bill of lading, with blank shipper and driver signature and date lines at the bottom. Graham: "Option A".

## Pages and routes
- `/bookings/:id`: the confirmation. It moves inside the form's parent route, so "Get new quotes" can refill the form.
- `/bookings/:id/bill-of-lading` and `/bookings/:id/labels`: print pages with no site header, outside the form route. Each has "Print" and "Back to booking".

## Messages (new; for Graham to approve before the build)
- Loading: "Loading your booking…"; documents: "Loading the bill of lading…" and "Loading the labels…"
- Load fails: "We could not load your booking. Please try again." with "Try again" (the documents: "We could not load the bill of lading. Please try again." and "We could not load the labels. Please try again.")
- No such booking: "We could not find this booking." with "Start a new quote".
- Date missing: "Date unavailable".
- Cancel dialog: title "Cancel booking BK-000001?" (the real number), body "This can't be undone. To ship again, you'll need new quotes.", label "Reason for cancelling", counter "n of 200" (limit read from `/api/limits/`), buttons "Keep booking" and "Cancel booking" ("Cancelling…" while waiting).
- Reason checks: empty or only spaces "Enter a reason for cancelling."; over the limit "A reason can be at most {limit} characters."
- Cancel fails for another reason: "We could not cancel this booking. Please try again." The typed reason stays.
- Cancelled page: "Cancelled", "Reason: {reason}", "No labels for a cancelled booking.", links "Bill of lading" and "Get new quotes".
- Bill of lading banner when cancelled: "Cancelled. Do not ship on this document."
- Labels page for a cancelled booking: "No labels for a cancelled booking." with "Back to booking".

## Cases (each becomes a test with a fake `fetch`, unless marked manual)
1. **Opening the confirmation:** "Loading your booking…", then the page; calls: the booking, then the bill of lading and the quote together, then the quote's request (for "Get new quotes"); nothing is created.
2. **Booked page:** "Booked", the number, carrier name, pickup date, estimated delivery date, total; links "Bill of lading" (to its route) and "Pallet labels" (to its route); a "Cancel booking" link; no contacts, no price breakdown.
3. **A date cannot be loaded:** the bill of lading or the quote call fails: the page still shows the booking and "Date unavailable" in the missing place.
4. **The cancel dialog:** opens with the focus in the reason box; Escape or "Keep booking" closes it and returns the focus to "Cancel booking"; the counter shows the limit from `/api/limits/` (a test uses another limit to show it is not written into the screen).
5. **Reason checks:** an empty or spaces-only reason shows "Enter a reason for cancelling." and sends nothing; a reason over the limit shows the over-limit message.
6. **Sending:** the body has the trimmed reason; one click sends one request; the button reads "Cancelling…" while waiting.
7. **Success:** the dialog closes and the page shows the cancelled state: "Cancelled", the reason, "No labels for a cancelled booking.", "Bill of lading" and "Get new quotes"; there is no "Cancel booking" link and no labels link.
8. **The API refuses (400):** its message appears under the reason box and the typed reason stays.
9. **Already cancelled (409):** the dialog shows the API's message while the booking is read again; when the read shows it is cancelled, the dialog closes and the page shows the cancelled state.
10. **Other cancel failures:** a network failure or a 500 shows "We could not cancel this booking. Please try again.", keeps the reason, and pressing Cancel again sends the request again (once).
11. **Opening a cancelled booking:** the cancelled state with its reason straight away.
12. **Get new quotes:** after cancelling, "Get new quotes" refills the form from the booking's request (read with the quote when the page opens) and goes to `/`; if the request could not be read, it opens a blank form.
13. **Bill of lading page:** the number, booking and pickup dates, carrier, shipper and consignee (name, street, city, state, ZIP, phone, email) side by side, the units table (quantity, type, description, class, weight, size, NMFC code, stackable), total weight, accessorials, special instructions, and the two signature lines; no price anywhere; "Print" calls the browser's print; a cancelled booking shows the banner.
14. **Labels page:** one 4 by 6 label per unit with booking number, "3 of 5", shipper and consignee name, city and state, destination ZIP, carrier, pickup date, unit type, weight, class, description, the barcode drawn from the API's `barcode` string (Code 128) and that string printed under it; "Print"; a cancelled booking shows "No labels for a cancelled booking." and the labels call is never made.
15. **Print layout (manual):** printed to PDF in Chrome, the labels page for a 3-unit booking gives 3 pages of 4 by 6 inches and the bill of lading gives one letter page. Done 2026-11-30: 3 pages of 288 by 432 points and 1 page of 612 by 792 points.
16. **Barcode check (manual, once):** a label's barcode is decoded from a picture of it and equals the API's string. Done 2026-11-30 with the zxing-cpp decoder: the picture decoded as Code 128 `BK-000002-01-03`, the string the API gave for that label.
17. **Page problems:** unknown booking, failed load and failed document load show the messages above with their actions.
18. **Keyboard and labels:** the dialog traps focus while open; the reason box has a visible label and its message is tied to it (`aria-describedby`); the links and buttons are reachable from the keyboard.
19. **Screenshots (manual):** the confirmation, the cancel dialog with its message, the cancelled page, the bill of lading (booked and cancelled) and a label, at phone and desktop widths, added to `docs/screenshots/` and listed in its README.
20. **Nothing else breaks:** `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass; the back-end suite and ruff still pass.

## Definition of done
Cases 1 to 14, 17, 18 and 20 pass; cases 15, 16 and 19 shown to Graham and approved; the messages approved before the build; decisions rows written; README updated.

## Choices the agent made while building, for Graham to review
- The two print pages sit outside the site frame (no header), so they print clean; their "Start a new quote" is a link to a fresh form.
- The page heading says the status ("Booked" or "Cancelled"); there is no separate "Confirmed" badge as in the Q1 picture. The cancelled page shows the number, the reason and the links only.
- "Cancel booking" on the page is a button that looks like a link, because it opens a dialog.
- "Get new quotes" uses the request read at load time; if it could not be read, the form opens blank (no new message).
- The bill of lading shows each unit's weight and size "each", as the API gives them, and the total weight with a thousands comma ("1,200 lb"); it leaves out the location type, which the API also gives.
- A label shows the shipper's name, city and state, and the consignee's name, city, state and ZIP, as the API gives them.
- `jsbarcode` is pinned at 3.12.3 (MIT).

## Consequences Graham should know about
- There is no authentication, so anyone who knows or guesses a booking's number can open its documents and cancel it. This is the same known limitation as for quotes; it matters more now because cancelling changes data.
- The labels page and the bill of lading page print through the browser, so the exact paper size depends on the printer's settings; the page asks for 4 by 6 inches and letter size.
- One new dependency, `jsbarcode`, enters `package.json` and the lock file.

## Out of scope
Downloading a PDF; emailing documents; editing contacts after booking; tracking and statuses beyond booked and cancelled (Slice 4); authentication.
