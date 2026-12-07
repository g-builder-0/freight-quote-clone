# Slice 15: Saved contacts (address book)

Status: Built (2026-12-07), awaiting Graham's review and commit. Approved by Graham (2026-12-07); he chose the design questions (D-050): server storage, one entry per contact, booking page only. The build started after Slice 14 was committed, because both slices change `docs/openapi.yaml`, `schema.d.ts`, the README and `docs/decisions.md`.

## Goal
A shipper who books for the same few people and places can save a contact once and choose it on any later booking, from any computer, instead of typing a name, phone and email again.

## In scope
- A `SavedContact` model (label, name, phone, email, owner, created time) and a migration.
- `/api/saved-contacts/`: list, create, change and delete (D-053).
- Booking page: for the shipper and for the receiver, a "Saved contacts" choice list that fills that contact's three fields, and a "Save to contacts" button that stores what is typed under a label.
- A "My contacts" page at `/contacts` with a header link: list, add, edit and delete (with a confirmation).

## Out of scope
- Addresses, location types or anything on the quote form (D-050).
- A default contact, search, sorting, import, export, sharing between accounts, suggestions while typing.
- Linking a booking to a saved entry (D-052); updating past bookings.
- Adding the model to the Django admin (D-057).
- Contacts on the Book again copy (Slices 12 and 13 stay as they are).

## Rules
- Label: required, trimmed, at most 60 characters, unique within the account ignoring case. Name, phone and email: exactly the booking's contact rules (`clean_contact`): all required, the phone stored as NNN-NNN-NNNN.
- At most 50 entries per account; creating the 51st is a 400 that says so.
- Every request needs sign-in (401 otherwise). An entry that belongs to another account is 404 for read, change and delete.
- The list is alphabetical by label, ignoring case, then by id.
- Deleting or changing an entry never changes a booking.

## Worked examples
Drafted by the agent from the rules; Graham to confirm or change.

1. Anne saves "Dallas warehouse" (Dana Cole, 214-555-0101, dana@example.com). The list shows it. Ben's list is empty.
2. Anne saves a second entry also labelled "dallas WAREHOUSE": 400 "You already have a contact with this label."
3. Anne saves "Acme", with phone "(214) 555-0102": it is stored as 214-555-0102.
4. Anne saves a contact with no email: 400 naming the email, the same words the booking uses.
5. Anne holds 50 entries and saves another: 400 "You can save up to 50 contacts."
6. Anne edits the phone on "Acme"; BK-000007, booked with the old phone, still shows the old phone.
7. Anne deletes "Acme" after confirming; it is gone and BK-000007 is unchanged.
8. Ben asks for Anne's entry by its id: 404.
9. On the booking page Anne picks "Dallas warehouse" for the shipper: the three shipper fields fill; the receiver, the instructions and the "copied from" note are untouched. She picks again for a different entry: the three fields are replaced.
10. Anne types a receiver by hand, presses Save to contacts, types the label "Atlanta dock" and saves; it appears in both choice lists and on `/contacts`.
11. The saved contacts cannot be loaded: no choice lists, a short note, and the booking still works.

## Numbered cases (each becomes a test)
Back end:
1. Create returns 201 with the entry; the phone is normalized; the label, name, phone and email are required and checked with the booking's rules (each error names its field).
2. Label: trimmed; 60 characters fine, 61 is 400; duplicates ignoring case are 400, also on change (an entry may keep its own label).
3. The 51st entry is 400; deleting one lets another be created.
4. The list shows only the signed-in account's entries, alphabetical by label ignoring case; it is not paged.
5. Change (PUT and PATCH) works; another account's entry is 404 for read, change and delete; signed out is 401 everywhere.
6. Delete returns 204 and removes the row.
7. A booking made with a contact keeps its own values after the saved entry is changed or deleted.
8. The list needs the same number of queries for 1 and for 30 entries.
9. OpenAPI: the endpoints, the 400s, the 401 and the 404 are described; `docs/openapi.yaml` and `schema.d.ts` are regenerated; the migration is current (`makemigrations --check`).
Front end:
10. The booking page shows a choice list and a Save to contacts button for each of the two contacts (labelled); they are left out while the list loads and when it fails (case 15).
11. Choosing an entry fills that contact's three fields and only those; choosing another entry replaces them; the "choose" prompt option changes nothing.
12. Save to contacts asks for a label, sends the three fields as typed and the label, adds the entry to both choice lists, and keeps what is typed; the server's field errors (including a duplicate label) appear beside the right field.
13. Save to contacts does not book, and does not touch the "copied from" note or the pointer.
14. `/contacts`: header link; list; add; edit; delete with a confirmation (Cancel changes nothing); an empty state; field errors from the server shown.
15. A failed load of the list on the booking page leaves booking usable with a short note; a failed delete or save shows a message and changes nothing.
16. Signed out, `/contacts` goes to sign-in and returns.
17. Other tests unchanged: Slices 12 and 13 behavior stays (the copy never overwrites typing; Clear contacts empties the six fields).

## Definition of done
Back-end and front-end checks pass (`manage.py test`, `makemigrations --check`, `ruff check`, `ruff format --check`, `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`); `docs/openapi.yaml` and `schema.d.ts` are current; mutation checks (drop the owner filter, case-sensitive label uniqueness, skip the booking rules, no cap, delete changes a booking, choosing overwrites the other contact, choose touches the note, Save sends the wrong group) are all caught; the app has been run with two accounts, photographed at desktop and phone width; the README is updated with a Privacy line (D-050, D-057); a fresh clone passes everything.

## Departures from the plan
Built exactly to D-050 to D-057 and the numbered cases. Test counts: back end 629 to 671 (42 new, in `quotes/tests/test_saved_contacts.py`, plus the OpenAPI schema test now lists 27 operations); front end 285 to 324 (24 on the booking page, 15 on `/contacts`; the first `BookingScreen` test now also counts the saved-contacts read).

- **D-058 (Assumed):** a read of one entry (`GET /api/saved-contacts/{id}/`) exists although the spec named only list, create, change and delete. The front end does not use it.
- **D-059 (Assumed):** the choice list shows only when the account has an entry; Save to contacts is always shown once the list has loaded. A load failure leaves both out (case 10 and 15).
- **D-060 (Assumed):** Enter in the label box saves and never books; a second Enter during the save is ignored.
- **Code placement:** the serializer and viewset live in a new module `quotes/saved_contacts.py` (not `views.py` or `serializers.py`); only the route was added to `quotes/urls.py`. The request body in the schema is a separate four-field serializer, because the stored entry also has an id and a created time.
- **Test helper:** the default routes in `frontend/src/test/fakeApi.ts` now answer `GET /api/saved-contacts/` with an empty list, so older screens' tests did not each need a route.
- **Label duplicates are enforced twice:** by the serializer (`iexact`, which gives the field message) and by a database rule on `lower(label)` per owner. The serializer check alone is not tested in isolation, because the database rule produces the same answer (see the mutation note below). SQLite's `lower()` and `iexact` handle plain English letters only, so "Zoë" and "ZOË" count as different labels there.
- **The cap is not locked:** two requests at the same moment can pass the 50-entry check by one. A booking-sized risk; a lock was not worth the complexity.
- **Mutation checks (all caught except one equivalent):** dropping the owner filter; skipping the booking rules; no cap; list not alphabetical; a change counting itself as a duplicate; PATCH ignoring stored values; labels not trimmed; database rule made case-sensitive; choosing overwriting the other contact; choosing touching the "copied from" note; Save sending the shipper's fields for the receiver; the API's messages landing on the wrong contact; choosing keeping old messages; a saved entry not added to the list; Enter booking; a second Enter saving twice (first missed, a test was added). The one that survives, making only the serializer's duplicate check case-sensitive, is equivalent: the database rule still refuses the entry and the same 400 message is sent.
- **Not mutation-tested:** "delete changes a booking". A booking has no link to a saved entry (D-052), so no one-line change in the saved-contacts code can reach one; case 7 tests the behavior directly.
- **Real app run:** two accounts on the dev servers (Django 8000, Vite 5173) with screenshots at desktop and phone width in `docs/screenshots/slice15_*`: choosing, saving with a duplicate label (message beside the label), Save by Enter without booking, the `/contacts` page (add with field errors, edit, delete with confirmation), and a second account that sees only its own two entries and gets 404 for the first account's ids (read and delete).
