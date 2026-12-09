# Screenshots

Pictures of each front-end screen, for people who want to see what the app does without running it. Every screen's pictures go here.

## Naming
`screen<number>_<screen name>_<desktop or phone>_<order>_<what it shows>.png`

For example `screen1_quote_form_desktop_3_page2_estimate.png`. Desktop pictures are 1280 pixels wide and phone pictures are 390 pixels wide.

## Contents
| Screen | Pictures |
|---|---|
| 1. Quote request form (`/` and `/items`) | page 1 with errors, page 1 filled in with a help box open, page 2 with the live estimate, page 2 with errors, each at desktop and phone width |
| 2. Quotes (`/requests/:id/quotes`) | the quotes in a date grid, a quote's details pop-up, a quote that cannot be booked (card and pop-up), the message when the quotes cannot be loaded, and a booked quote and its siblings dimmed with their reasons, each at desktop and phone width |
| 3. Booking (`/quotes/:id/book`) | the form filled in, the messages for empty fields, the API's messages under the fields, a quote that cannot be booked, and the booking-failed message, each at desktop and phone width |
| 4. Booking confirmed (`/bookings/:id`, `/bookings/:id/bill-of-lading`, `/bookings/:id/labels`) | the confirmation, the cancel dialog with its message, the cancelled page, the bill of lading (booked and cancelled) and three pallet labels, each at desktop and phone width |
| 5. Slice 20 additions | the quick pickup dates (desktop, phone), My shipments with all five status colours, and quote cards with "Expires in 7 days" (`slice20_*.jpg`, taken 2026-12-09 against the real API with demo data) |
| 6. Slice 21 additions | the Book buttons on the quotes page, a quotes page where no card can be booked, My shipments with items on each row, and the quotes page at phone width (`slice21_*.jpg`, taken 2026-12-09 against the real API with demo data) |

Taken on 2026-11-30 from the running app against the real API. (The picture of a quote that cannot be booked has one quote of a real set whose expiry time was moved into the past in the database; the load-failed picture has the quotes request blocked; the booking-failed picture has the booking request blocked; the cancelled pictures show a booking cancelled with the reason "Shipment date changed".) A picture shows the screen as it was on that date; retake it when the screen changes.
