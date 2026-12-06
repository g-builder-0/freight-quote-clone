# Slice 12: Contacts on a repeat booking

Status: Built, awaiting Graham's approval to commit (2026-12-06). Graham chose this slice and accepted the "pointer" design after a discussion of where the contacts should be kept ("I accept"). Every point marked "Assumed" is the agent's recommended default, not something Graham chose; change any of them before anything is committed.

## Goal
A shipper who presses Book again on My shipments and later reaches the booking page finds the shipper and receiver contacts of that earlier shipment already filled in, so the repeat booking needs no retyping. They can change any of it.

## How it works
1. **Book again** (Slice 11) already keeps the old request as the quote-form draft. It now also keeps a small *pointer* in the shipper's browser: the id of the booking they pressed Book again on. The pointer holds no contacts.
2. The shipper goes through the quote form and the quotes as usual. Creating quotes removes the draft but not the pointer: the booking page comes after that step, which is why the pointer is not part of the draft.
3. When the **booking page** opens and a valid pointer exists, the page reads that booking from the server (the same read the confirmation uses). If it is the shipper's own booking, both contacts are copied into the six fields and a note says so. The server decides ownership: another account's booking answers 404 (D-008).
4. The pointer is removed when a booking is completed, on "Start over" and any other "start a new request", on Sign out, and after 7 days. It is replaced if Book again is pressed on another shipment.

## In scope
- The pointer (account in its key, version, saved-at time, booking id) in local storage; read back as untrusted (D-030 applies).
- Pre-filling name, phone and email for shipper and receiver on the booking page, with the note "Contacts copied from BK-000001. Check them before you book."
- Special instructions are never copied (Assumed: they belong to one shipment, such as "call before delivery").
- Pre-fill only into a form that is still empty when the answer arrives (Assumed): a shipper who has already started typing is never overwritten.
- If the booking cannot be read (lost, not theirs, connection down), the form stays empty and says so: "We could not copy the contacts from your earlier shipment. Enter them below." The pointer is removed on a 404 and kept on any other failure.
- A normal request (no Book again) has no pointer and a blank contact form, as today.

## Out of scope
- An account address book or saved contacts; copying contacts into the quote draft; editing the pointer by hand; a different booking chosen on the booking page; syncing devices.
- Pre-filling from "the most recent booking" when there is no pointer.

## Known limitation
The pointer lasts until a booking is completed, the shipper starts over, signs out or 7 days pass. A shipper who presses Book again, changes the whole route in the form and books will still be offered the old contacts, with the note naming the old booking. They can change them, and the note says to check them.

## Worked examples
Drafted by the agent. Graham to confirm or change.
1. Dana presses Book again on BK-000001, fills in a pickup date, gets quotes and picks one. The booking page shows Shipper and Receiver contact filled in from BK-000001, empty Special instructions, and the note naming BK-000001. She changes the receiver's phone number and books.
2. Dana presses Book again, then reloads the booking page. The contacts are filled in again (the pointer survived; nothing else was stored).
3. Dana requests quotes normally, with no Book again. The booking page is blank.
4. Dana presses Book again, then Start over. Later she books a new quote: blank form.
5. Marcus signs out on a shared computer after Book again. His pointer is gone; Dana signs in and sees a blank booking page.
6. Dana presses Book again on BK-000001, then on BK-000002. The booking page uses BK-000002.
7. The pointer is 8 days old: ignored and removed. A pointer that is not valid JSON, has another version, or an id that is not a whole number above zero is ignored and removed.
8. The connection fails when the booking page asks for BK-000001: the form is blank, the message says contacts could not be copied, and a reload tries again. If the booking answers 404 the pointer is removed.
9. Dana starts typing in "Shipper contact" before the contacts arrive: nothing she typed is replaced and the note does not appear.

## Numbered cases (each becomes a test)
1. Book again on a row writes the pointer (the booking id, for this account) as well as the draft. A later Book again replaces it. A failed or "not found" copy writes no pointer and leaves an existing one alone.
2. The pointer is stored under the account's own key; another account's pointer is not read; the pointer holds no contact data.
3. A pointer older than 7 days, not valid JSON, of another version, or with an id that is not a positive whole number is ignored and removed.
4. When storage cannot be read or written, nothing breaks and the booking page is blank.
5. The booking page with a valid pointer reads that booking once, fills all six contact fields, leaves Special instructions empty and shows the note naming the booking number. The fields can be edited and the booking sent with the edited values.
6. The booking page without a pointer makes no read of a booking and shows no note.
7. If any contact field already holds text when the booking arrives, nothing is filled in and no note appears.
8. A failed read leaves the form empty, shows the failure message and keeps the pointer; a 404 shows the same message and removes the pointer. Neither stops the form from being used and sent.
9. Creating quotes keeps the pointer. A completed booking, Start over, "Start a new quote" (from the quotes screen, a missing quote and the confirmation) and Sign out remove it. "Get new quotes" on a quote that can no longer be booked refills the same request, so it keeps the pointer. An expired session keeps it.
10. A booking that is not bookable (expired quote) does not read the pointer's booking.
11. No back-end change: the booking read the page uses is the existing `GET /api/bookings/{id}/`; the suite and the schema checks are unchanged.

## Definition of done
`npm test`, `typecheck`, `lint` and `build` pass; the back-end suite, `ruff check .` and `ruff format --check .` still pass; the real app has been run: Book again, quotes, booking page filled from a real booking (screenshots at desktop and phone width), blank without Book again, cleared by Sign out; the README says what is stored in the browser and when it is removed.
