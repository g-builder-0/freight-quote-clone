# Slice 11 plan: Keep the quote draft, and book again

A record, not an approval gate. Departures are written at the bottom.

## Steps
1. Spec drafted; decisions D-027 to D-030 logged in `docs/decisions.md`.
2. Back end first (small): `quote_request` on `BookingSummarySerializer`, test, regenerate `docs/openapi.yaml` and `schema.d.ts`.
3. Tests first, then code, for `form/draft.ts` (the browser store: save, load, clear, validity, expiry, past date), then the form layout (restore, notice, Start over, clearing), then sign-out clearing, then Book again on My shipments.
4. Full checks; mutation checks (skip the account key, skip expiry, skip validity, keep the draft after a successful send, copy the old pickup date, skip clearing on sign-out); real app run with screenshots at desktop and phone width.
5. README, decisions, spec status; commit after Graham approves the message and file list (squashed if made in several commits); Graham pushes (or approves a push); clean-clone check.

## Files expected
`quotes/serializers.py`, `quotes/tests/test_booking_list.py`, `docs/openapi.yaml`, `frontend/src/api/schema.d.ts`; front end: `form/draft.ts` (new) and its test, `form/messages.ts`, `pages/QuoteFormLayout.tsx`, `pages/formContext.ts`, `pages/QuoteFormPage1.tsx`, `pages/QuotesPage.tsx` (if it needs to clear), `account/AccountProvider.tsx`, `pages/ShipmentsPage.tsx`, `shipments/messages.ts`, `api/bookAgain.ts` (new), tests, `styles.css`; `README.md`, `docs/decisions.md`, this spec and plan, screenshots.

## Decisions relied on
D-006 (Django's user), D-007 and D-008 (a record that is not yours is a 404), the existing refill rule, and the new D-027 to D-030.

## Departures from the plan
- Added `frontend/src/test/setup.ts` and a `setupFiles` entry in `vite.config.ts`: local storage is shared by all tests in a file, so each test now starts with it empty.
- Added `pages/DraftNotice.tsx` (the "kept" note and Start over) and `api/bookAgain.ts`; the "kept" note is shown on both pages, and an unfinished first page opens with "Check the details on this page, then press Next." instead of "details were lost".
- The "copied from" note comes from navigation state and is removed from the history entry after it is read, so a reload shows the "kept" note instead.
- Mutation checks: 19 deliberate breaks. 16 were caught at once. Two (a copied draft saying page 1 is done, and a copied old pickup date when that date had passed) are not visible to a test because loading recomputes them; I made the second visible by giving the test shipment a future date, and the first is left as an equivalent break. A guard against pressing Book again twice was removed because the disabled button already does that job and the guard could not be tested separately.
- Real app: typed form restored after a reload; Start over removed it; Book again filled the form from a real booking (date blank, liftgate on, both items); a blocked request showed the "could not send" message with the details still there and after a reload; quotes created removed the draft; Sign out removed it.
