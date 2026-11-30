# Slice 5 front end, screen 1: the quote request form (spec)

Status: APPROVED 2026-11-30. Graham approved questions 1 to 9 (his words are quoted below), including the cases, the definition of done and the plan, and on 2026-11-30 approved all six help pop-up texts ("i approve all 6"). Build in progress.

## Goal
The shipper describes a shipment and gets quotes. The screen collects the pickup and delivery details (page 1) and the items (page 2), shows live help while typing (suggested class, running estimate), sends the request, and moves to the quotes screen. It replaces the skeleton's placeholder page at `/`.

## Decided earlier (Graham; see `docs/decisions.md`)
- Two pages. Page 1: locations, location types, pickup date, liftgate and appointment. Page 2: item details ("they require the user to fill out forms whose data is not directly related").
- Location types are radio buttons.
- Liftgate and appointment sit next to each other, each with a "?" pop-up (the agent's reading of Graham's wording; still to be confirmed).
- Freight class is an editable suggestion calculated from density ("This will help avoid mistakes by customers who are confused about the class system").
- Running totals and the suggested class update live while the shipper types ("it gives the customer clarity about the total cost of their booking as soon as possible"). Line items go in a "?" pop-up. One price per carrier, with the note "Estimate only. Your final price is set when you request quotes."
- Contacts and personal information are not asked here, only at booking.
- Waiting state is a short "Getting your quotes" message.
- Friendly, plain-language messages that say what to change, never hard-coding values the API owns (such as the weight limit).
- Extra help text and plain language throughout; Style A with "?" pop-ups that open from a keyboard or a mouse, close with Escape and return focus; pop-up wording is written per screen and shown to Graham first.
- Payment is out of scope. No authentication for now.

## Facts from the API (checked 2026-11-30 against `docs/openapi.yaml` and the code)
- `POST /api/quote-requests/` takes `origin_` and `destination_` street (200), city (100), state (2 letters), postal code (`12345` or `12345-6789`) and location type (`business_dock`, `residential`, `limited_access`, `construction_site`); `pickup_date`; optional `liftgate_requested` and `appointment_requested`; and `handling_units`, a list with at least one unit. It returns 201 with the saved request, including each unit's `density` and `suggested_class`.
- A unit has `unit_type` (`pallet`, `crate`, `drum`, `carton`), `quantity` (whole number, 1 or more), `length_in`, `width_in`, `height_in`, `weight_lb` (whole numbers; limits come from `GET /api/limits/`), `commodity_description` (200 characters), and optional `stackable`, `nmfc_code` and `freight_class` (blank or one of 50, 55, 60, 65, 70, 77.5, 85, 92.5, 100, 110, 125, 150, 175, 200, 250, 300, 400, 500).
- The pickup date must be a weekday after today (America/Chicago). It is checked when the request is created, and again when quotes are created. The rule is the API's; a 400 names `pickup_date`.
- A 400 on a unit comes back as a list with one entry per unit, each naming the field that failed (`handling_units[0]` in the existing tests).
- `POST /api/quote-requests/{id}/quotes/` takes no body and creates one quote per carrier. Each call creates a new set, so calling it twice creates two sets. `GET` on the same address lists the quotes already created.
- `POST /api/class-preview/` takes one unit's weight and three dimensions and returns `density` (2-decimal string) and `suggested_class`.
- `POST /api/price-preview/` takes both ZIP codes, both location types, the two flags and the units (quantity, three dimensions, weight, optional class), and returns one price per carrier (carrier, total, transit days, line items) plus the note. A 503 means there is no tariff.
- A request sample with known-good values exists in the back-end tests (`quotes/tests/test_api.py`): Allen TX 75002 (business dock) to Chicago IL 60601-1234 (residential), one pallet of 400 lb, 60 x 40 x 30 in, stackable, "Boxed widgets". The class preview worked examples are in `slice_05_class_preview.md` (for example 500 lb, 48 x 40 x 48 in gives density "9.38", class 100).

## Decided by Graham on 2026-11-30 (his words)
- **Who creates the quotes (P1).** Screen 1 makes both calls, in order, behind "Getting your quotes": create the request, then create its quotes. The quotes screen at `/requests/:id/quotes` only reads (`GET`). Graham: "option A. I don't want the user to be generating multiple sets of quotes when only intending to generate 1." So a double click on the final button sends one request, and a retry after a failed quotes call repeats only the quotes call, never the create call. If the second call fails, the saved request stays and the shipper sees a plain message with a retry.
- **Two pages and their addresses (P2).** Page 1 at `/` and page 2 at `/items`, sharing one set of typed values in a parent component, so the browser's back button works and "Back" keeps everything typed. A reload loses the typed values; opening or reloading `/items` returns to `/` with a plain message saying why. Graham: "I choose option A. It shows the shipper that all pages are related to the same form for the same shipment."
- **Items (P3).** Each item is a bordered block ("Item 1", "Item 2") with a type list, quantity, weight, length, width, height, description and class; "Add another item" below, "Remove" on every block after the first, never fewer than one item. The class list opens on "Suggested: 100" (for example) once the weight and size are filled in; it is sent only when the shipper changes it, otherwise it is left out and the server suggests the same class. Graham: "yea i agree with your recommendation".
- **Optional unit fields (P4).** Include "stackable" (a checkbox, unchecked at the start, with a "?" pop-up). Leave the NMFC code out. Graham: "if there is no pressing reason to get the NMFC code from the shipper as soon as possible, then we can leave it out and add it later if necessary". (Checked: neither field changes a price; both are only stored and copied to the bill of lading.)
- **Live help (P5, P6).** The class preview runs per item and the price preview for the whole shipment, each after the shipper pauses for about 400 milliseconds, and neither runs until its required inputs are all valid. While the item is incomplete the estimate panel shows a quiet line, "Your estimate will appear here once the item is filled in." A failed preview shows a plain message and the form still works. The estimate is a panel on page 2, one row per carrier (name, total, "N days") with the note, and a "?" pop-up for the line items. Graham: "i approve live previews with about 400ms".
- **Errors (P7, P8).** A problem is shown beside its field in plain words after the shipper leaves the field, and when Next or the final button is pressed. Limits shown in messages and hints come from `GET /api/limits/`. API 400s are mapped to friendly text, and an error with no friendly version shows the API's own message. A 400 that names a page 1 field (such as the pickup date) returns the shipper to page 1 with the message beside that field and everything else still filled in. Graham: "i agree with the recommendation".
- **State and ZIP (P9, changed from the first draft).** State is a dropdown of the 51 codes the API accepts (50 states and DC), shown as the name with the code. ZIP is a text box, checked on leaving the field with the same pattern the API publishes for postal codes. A ZIP that matches but does not exist is not caught (the API does not check that either). Graham: "i choose the dropdown. A shipper could memorize every state abbreviation before using FreightQuote but why bother?"
- **Help pop-ups (P10).** The wording of all six pop-ups (location type, liftgate, appointment, freight class, stackable, the estimate's line items) is drafted and approved by Graham as a list before the screen is built. Text never hard-codes a fee or limit the API owns. Graham: "I want the shippers to be able to understand what they are selecting before they make their selections so I want the wording to be approved first".

## Approved help pop-up wording (Graham, 2026-11-30: "i approve all 6")
1. **Location type:** "Tell us what kind of place this is. A residential address, a limited-access site, or a construction site adds a fee, which you'll see in your estimate. A business with a loading dock adds none."
2. **Liftgate:** "A liftgate is a lift on the back of the truck that lowers your freight to the ground. Choose it if the location has no loading dock. It adds a fee, which you'll see in your estimate."
3. **Appointment:** "Choose this if the receiver needs the carrier to arrange a delivery time with them first. It adds a fee, shown in your estimate. You'll be asked for the receiver's phone number when you book, so the carrier can set it up."
4. **Freight class:** "Freight class is a standard number carriers use to price freight. We suggest one from your item's weight and size. Change it only if you know your freight belongs in a different class."
5. **Stackable:** "Check this if other freight can safely be placed on top of this item. It appears on your bill of lading and does not change your price."
6. **Estimate details:** "This shows what makes up each estimate: the line-haul charge, fuel, and any extras like liftgate or residential delivery. It's an estimate only. Your final price is set when you request quotes."

## Cases (each becomes a test with a fake `fetch`, unless marked manual)
1. **Page 1 to page 2 and back:** a valid page 1 moves to `/items`; the browser's back button and "Back" return to page 1 with every value kept.
2. **Page 1 problems:** a missing or invalid required field blocks the move and shows a plain message beside the field, after the shipper leaves it and when Next is pressed.
3. **Items:** one item at the start; add and remove; the last item has no Remove.
4. **Class preview:** entering 500 lb, 48 x 40 x 48 in shows density "9.38" and "Suggested: 100" from a fake response; incomplete input makes no call; a fake 400 shows nothing technical; the call is made once after a pause (a test counts calls while keys are typed quickly).
5. **Price preview:** valid inputs show one row per carrier and the note; incomplete inputs make no call and show the quiet "Your estimate will appear here" line; a fake 503 shows a plain message and the form still works.
6. **Submit:** the known-good sample above sends exactly that body to the create call (the class and NMFC code left out), then calls the quotes creation once, then moves to `/requests/{id}/quotes`; "Getting your quotes" shows while it waits. A double click on the final button sends exactly one create request.
7. **Server 400 on submit:** a fake 400 naming `pickup_date` returns to page 1 with a plain message beside the date and every other value still filled in.
8. **Quotes step fails:** a fake 503 or 400 on quotes creation shows a plain message and a retry; the retry calls only the quotes creation, never the create request again, and no second request is created.
9. **Reload on `/items`:** lands on `/` with a plain message saying the details were lost.
10. **Class sent only when changed:** an unchanged class is left out of the body; a changed class is sent.
11. **State and ZIP guards:** the state dropdown holds exactly the codes in the back end's list (`quotes/validators.py`); the front end's ZIP pattern equals the postal code pattern in `docs/openapi.yaml`; each fails with a message saying what to update.
12. **Keyboard and screen reader basics:** every field has a label; each radio group has a group name; a "?" pop-up opens and closes from the keyboard, closes with Escape and returns focus (manual and a test).
13. **Screenshots (manual):** page 1, page 2 and an error state at phone and desktop widths, shown to Graham.
14. **Nothing else breaks:** `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass; the back-end suite still reports 418 tests OK and ruff is clean.

## Definition of done
Cases 1 to 12 and 14 pass; case 13 shown to Graham and approved; the six pop-up texts approved by Graham before the build (done); decisions rows written for `docs/decisions.md`; README mentions the form; no change to the back end.

## Out of scope
The quotes, booking and confirmation screens (later specs); saving a half-filled form across a reload; error, warning and success colors beyond what this screen's messages need (chosen when the first message is built, with the contrast checked); dark mode; authentication.
