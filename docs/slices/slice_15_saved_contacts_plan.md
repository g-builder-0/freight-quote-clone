# Slice 15 plan: Saved contacts

A record, not an approval gate. Departures are written at the bottom.

## Steps
1. Spec drafted; decisions D-050 to D-057 logged.
2. Wait for Slice 14 to be committed, then start from that commit so the generated files do not conflict.
3. Back end, tests first: model and migration (`quotes/models.py`), a serializer that reuses `clean_contact`, a viewset with list, create, change and delete, route in `quotes/urls.py`; regenerate `docs/openapi.yaml` and `schema.d.ts`.
4. Front end, tests first: `api/savedContacts.ts` (reads and writes), `booking/SavedContactPicker` pieces in `pages/BookingPage.tsx`, `pages/ContactsPage.tsx`, header link, messages, styles.
5. Full checks; mutation checks (see the spec); real app with two accounts and screenshots at desktop and phone width.
6. README, spec status; commit after Graham approves the message and file list; Graham pushes; clean-clone check.

## Files expected
Back end: `quotes/models.py`, `quotes/migrations/00NN_savedcontact.py`, `quotes/serializers.py` (or a new `saved_contacts.py`), `quotes/views.py`, `quotes/urls.py`, `quotes/tests/test_saved_contacts.py`, `docs/openapi.yaml`.
Front end: `api/schema.d.ts`, `api/savedContacts.ts`, `pages/BookingPage.tsx`, `pages/ContactsPage.tsx`, `App.tsx` (route), the header component, `booking/messages.ts`, `styles.css`, new test files.
Docs: `README.md`, `docs/decisions.md`, this spec and plan, screenshots.

## Decisions relied on
D-008 (404 for another account's data), D-017, D-033 (a lost connection never blocks a booking), D-050 to D-057.

## Departures from the plan
See the Departures section of the spec (`docs/slices/slice_15_saved_contacts.md`): D-058 to D-060, the new module `quotes/saved_contacts.py`, the fakeApi default route, and the mutation and real-app results. The files built match the list above, with `quotes/saved_contacts.py` in place of edits to `serializers.py` and `views.py`, and `savedContacts/` components in place of edits to `booking/messages.ts`.
