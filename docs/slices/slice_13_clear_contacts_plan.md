# Slice 13 plan: Clear contacts

A record, not an approval gate. Departures are written at the bottom.

## Steps
1. Spec drafted; decision D-035 logged in `docs/decisions.md`.
2. Tests first, then code (`pages/BookingPage.tsx`, `booking/messages.ts`, `styles.css`).
3. Full checks; mutation checks (leave a field, leave the note, keep the pointer, clear the instructions, clear the other account's pointer, no focus move, button on the failure message); real app run with screenshots at desktop and phone width.
4. README, spec status; commit after Graham approves the message and file list; Graham pushes; clean-clone check.

## Files expected
Front end only: `pages/BookingPage.tsx`, `booking/messages.ts`, `styles.css`, `pages/ContactsOnRepeatBooking.test.tsx`; `README.md`, `docs/decisions.md`, this spec and plan, screenshots.

## Decisions relied on
D-031 to D-034 (the pointer and its lifecycle), and the new D-035.

## Departures from the plan
- Tests: 9 new (255 in all, up from 246). One was flaky at first (2 of 6 runs): the test opened the page three times without clearing browser storage between them, so the second page sometimes copied contacts from the first page's pointer. The code was right; the test now clears storage between phases and passed 12 runs in a row.
- Mutation checks: 13 deliberate breaks. 12 were caught at once; one (clearing every message instead of only the contact fields) survived until a test was added that a message about the special instructions is left alone.
- Real app: Book again, quotes, booking page with the button; Enter on the button emptied the six fields, removed the note and the pointer and left the typed instructions; typing went into Shipper name; a reload was blank; a booking made with new contacts (BK-000003) saved them. Screenshots at desktop and phone width.
- The button is a small text link, like "Start over" on the quote form; on a phone it is a smaller tap target than a full button.
