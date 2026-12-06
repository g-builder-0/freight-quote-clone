# Slice 12 plan: Contacts on a repeat booking

A record, not an approval gate. Departures are written at the bottom.

## Steps
1. Spec drafted; decisions D-031 to D-034 logged in `docs/decisions.md`.
2. Tests first, then code, for `booking/contactSource.ts` (the pointer store: save, load, clear, validity, expiry), then Book again writing it, then the booking page pre-filling, then the clearing points (booking done, start over, sign out).
3. Full checks; mutation checks (skip the account key, skip expiry, skip validity, store contacts in the pointer, overwrite typed text, copy the instructions, keep the pointer after booking or sign-out, clear it when quotes are created); real app run with screenshots at desktop and phone width.
4. README, decisions, spec status; commit after Graham approves the message and file list; Graham pushes (or approves a push); clean-clone check.

## Files expected
Front end only: `booking/contactSource.ts` (new) and its test, `booking/messages.ts`, `api/bookAgain.ts`, `pages/ShipmentsPage.tsx`, `pages/BookingPage.tsx`, `pages/QuoteFormLayout.tsx`, `account/AccountProvider.tsx`, `pages/BookAgain.test.tsx`, `pages/BookingScreen.test.tsx` (or a new test file), `styles.css` if the note needs it; `README.md`, `docs/decisions.md`, this spec and plan, screenshots.

## Decisions relied on
D-008 (a booking that is not yours is a 404), D-027 to D-030 (browser storage, expiry, Book again, untrusted storage), and the new D-031 to D-034.

## Departures from the plan
- Added `contactFrom` (in `booking/contactSource.ts`): the generated type for a booking's contacts is only "an object", so each field is checked to be text before it is shown; a booking whose contacts are not text is treated as a failed copy.
- The pointer is cleared in `QuoteFormLayout.startBlank`, so every "start a new quote" path (Start over, the quotes screen, a missing quote, the confirmation) clears it without separate code. "Get new quotes" on an unbookable quote refills the request, so it keeps the pointer.
- `ShipmentsPage.tsx` and `api/bookAgain.ts` pass the booking id (`shipment.id`) as well as the request id.
- No back-end change at all: the booking read the page uses already carries both contacts.
- Tests: 49 new front-end tests (246 in all, up from 197). Mutation checks: 20 deliberate breaks, all caught on the first run. Real app: Book again, quotes, booking page filled from a real booking BK-000001; a reload filled it again; a blocked read showed the message with the pointer kept; an edited receiver phone was saved on BK-000002 with empty instructions and the pointer removed; a request made without Book again had a blank form (screenshots at desktop and phone width).
