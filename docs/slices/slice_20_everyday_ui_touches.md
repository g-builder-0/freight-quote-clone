# Slice 20: Three everyday touches (pickup-date choices, plain expiry, status colours)

Status: Done (2026-12-09). Chosen by Graham ("Build a slice from 1, 2 and 3") from the agent's list of suggestions.

## Goal
Three small changes that make the app quicker to use and easier to read: one-click pickup dates on the quote form, "Expires in 2 days" instead of a date the shipper has to count from, and a colour of its own for every shipment status.

## What was found first (2026-12-09)
- Status colours already exist: `styles.css` gives picked up and in transit the same amber, delivered green and cancelled grey; booked is the blue tag. The agent's suggestion said every row was blue because the screenshots it looked at only had booked rows. What is genuinely missing is a colour for "in transit" that differs from "picked up" (D-098).
- The pickup date rule (a weekday, after today, today on the America/Chicago clock) belongs to the back end (`quotes/pickup.py`, `get_today`). The front end only checks that a date is typed and lets the API judge it (D-094).

## In scope
- Back end: `GET /api/pickup-dates/` returns the next two valid pickup dates (D-094). `docs/openapi.yaml` and `schema.d.ts` regenerated.
- Front end, page 1 of the quote form: two buttons under "Pickup date" that fill it in (D-095, D-096).
- Front end: card and booking-summary expiry reads "Expires today", "Expires tomorrow" or "Expires in N days" (D-097). The exact date and time stay in the details pop-up.
- Front end: five distinct, contrast-checked status colours on My shipments (D-098).
- README, decisions, screenshots.

## Out of scope
- The other suggestions: a "Book this quote" button on each card, trimming the repeated route on the quotes screen, richer shipment rows, a fixed bottom button on phones.
- Holidays (the API ignores them, so do the buttons).
- Colouring the status heading on the confirmation page or the timeline.
- Any change to how the API judges a pickup date, or to the help pop-up wording.
- Keeping the buttons correct for a page left open past midnight: the dates are read when page 1 opens, and the API still judges what is sent.

## Rules
- The two dates are the first and second business day after today on the America/Chicago clock, found by the same functions that judge a pickup date (`get_today`, `add_business_days`).
- The endpoint needs no sign-in, takes no body, changes nothing and is not rate-limited (the same as `GET /api/limits/`).
- The first button reads "Next business day" and shows its date; the second shows its date only. Pressing one puts that date in the Pickup date box, clears its error and shows the button as pressed; typing or picking another date un-presses it. The shipper can still type any date.
- If the dates cannot be read, no buttons are shown and the form works as it does today.
- Expiry on the shipper's own clock, by calendar day: same day "Expires today"; next day "Expires tomorrow"; 2 or more days "Expires in N days"; a day already past "Expired Nov 12". Only "today" keeps the warning style.
- Every status has its own background and text colour, with a contrast of at least 4.5 to 1; the label is always written, so colour is never the only signal.

## Worked examples
Dates are from the 2026 calendar: Tue Dec 1, Wed Dec 2, Thu Dec 3, Fri Dec 4, Sat Dec 5, Sun Dec 6, Mon Dec 7, Tue Dec 8. Drafted by the agent; Graham to confirm or change.

1. Today Tue Dec 1: the buttons are "Next business day: Wed Dec 2" and "Thu Dec 3".
2. Today Fri Dec 4, Sat Dec 5 or Sun Dec 6: the buttons are Mon Dec 7 and Tue Dec 8. (A calendar "in 2 days" from Friday would be Sunday, which the API refuses; this is why the second button is the next business day after the first.)
3. Pressing "Thu Dec 3" fills the Pickup date box with 12/03/2026 and the button shows as pressed; pressing "Wed Dec 2" moves it.
4. The pickup date was left empty and "Choose a pickup date." is showing: pressing a button removes that message.
5. A quote expiring at 5:30 PM on the day it is looked at says "Expires today"; at 9 AM the next day "Expires tomorrow"; seven days on "Expires in 7 days".
6. A shipper's clock is on 31 Oct at 8 PM and the quote expires on 2 Nov at 6 AM: "Expires in 2 days", even though a daylight-saving change falls between.
7. On My shipments a booked shipment is blue, picked up amber, in transit purple, delivered green and cancelled grey.

## Numbered cases (each becomes a test)
Back end, `quotes/tests/test_pickup_dates.py`:
1. Today Tue Dec 1: `{"dates": ["2026-12-02", "2026-12-03"]}`.
2. Today Fri Dec 4, Sat Dec 5, Sun Dec 6: `["2026-12-07", "2026-12-08"]`.
3. For each of 14 consecutive "todays", both dates pass `validate_pickup_date` (so they can never disagree with the rule).
4. No sign-in is needed; POST, PUT, PATCH and DELETE are 405.
5. The endpoint stores nothing.
6. "Today" is read from `get_today`, so the date follows the America/Chicago clock.
7. The schema describes the endpoint; `docs/openapi.yaml` and `schema.d.ts` are current (the existing schema tests).
Front end, `quotes/format.test.ts`, `pages/PickupChoices.test.tsx`, `shipments/statusColors.test.ts`:
8. Expiry: same day, next day, 2 and 7 days, across a month end and a daylight-saving change, and a past day.
9. The quotes cards and the booking summary show the new wording (the existing tests that expected "Expires Nov 19" are updated).
10. Two buttons appear with the dates the API gave; the first says "Next business day".
11. Pressing one fills the Pickup date box, shows pressed and clears the date error; pressing the other moves it; typing another date un-presses.
12. If the dates call fails, no buttons are shown and the form still works.
13. The date chosen is the one sent when quotes are requested.
14. Each of the five statuses has its own colours in `styles.css`, no two the same, each at least 4.5 to 1.

## Definition of done
`manage.py test`, `ruff check .`, `ruff format --check .`, `makemigrations --check`, and in `frontend/` `npm test`, `typecheck`, `lint`, `build` pass; `docs/openapi.yaml` and `schema.d.ts` regenerated; the new tests failed first; mutation checks (a wrong date, no pressed state, no clearing of the error, buttons shown on failure, the wrong day count, a status colour reused, a contrast below 4.5) are each caught; the real app run and photographed at desktop and phone width; README updated; the CI run after the push passes.
