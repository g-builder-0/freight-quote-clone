# Slice 5 front end, screen 4: the booking confirmation, documents and cancelling (implementation plan)

Status: APPROVED 2026-11-30 ("I approve"). Built. Spec: `slice_05_screen_4_booking_confirmed.md`.

## Steps (tests first)
0. **Wording first.** The messages in the spec are approved by Graham before any screen code is written.
1. **Tests, red first.** Cases 1 to 14, 17 and 18 as Vitest and Testing Library tests with a fake `fetch`; each fails before the code exists. Fake data: the Slice 3 booking, bill of lading and labels examples from `docs/slices/slice_03_booking.md`, not invented values.
2. **Hooks.** `useBookingConfirmation` (the booking, then the bill of lading and the quote together; each date can fail alone), `cancelBooking` in `api/` (sorts answers into done, invalid, conflict, failed), `useBillOfLading`, `useLabels`; screens never call the client directly.
3. **Routing.** `/bookings/:id` moves inside the form's parent route and replaces the stand-in; `/bookings/:id/bill-of-lading` and `/bookings/:id/labels` sit outside it.
4. **Confirmation and dialog.** Reuse screen 2's date and money formatting and screen 3's dialog pattern (focus, Escape, focus return).
5. **Documents.** The bill of lading page and the labels page with print styles (`@page` sizes: letter and 4 by 6 inches), "Print" and "Back to booking"; `jsbarcode` renders each barcode to SVG from the API's string.
6. **Style A** additions to `styles.css` using the existing variables; contrast checked for any new color.
7. **Checks.** `npm ci`, build, typecheck, lint, tests on a fresh copy; back-end suite and ruff; mutation checks (for example: the cancel sends twice on a double click, the reason is not trimmed, the limit is hard-coded, the labels call is made for a cancelled booking, the cancelled banner is missing, the price appears on the bill of lading, the barcode is drawn from a rebuilt string and not the API's), each caught by its test.
8. **Print and barcode checks** in headless Chrome: the page count and sizes of the printed labels and bill of lading, and one barcode decoded back to its string.
9. **Screenshots** at phone and desktop widths for Graham; delivery as before: a patch verified on a copy and applied to his folder; Graham runs it, commits and pushes. The agent does not commit or push.

## Risks I will watch
- **A wrong barcode that looks right:** the decode check in step 8 and the test that the drawn string is the API's.
- **Two cancels from one click:** the guard and case 6.
- **A cancelled booking showing live documents:** cases 7, 13 and 14.
- **Printing differs between browsers:** I check Chrome only and say so.

## Questions for Graham
None open: questions 1 to 7 are answered and recorded with his words in the spec.
