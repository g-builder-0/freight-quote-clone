# Slice 5 front end, screen 3: the booking screen (implementation plan)

Status: APPROVED 2026-11-30 ("i approve"). Spec: `slice_05_screen_3_booking.md`. Starts only after backend change 3 is committed and pushed.

## Steps (tests first)
0. **Wording first.** The messages in the spec are approved by Graham before any screen code is written.
1. **Tests, red first.** Cases 1 to 13 as Vitest and Testing Library tests with a fake `fetch`; each fails before the code exists. Fake data: the Slice 3 contacts and the real 400 bodies from the contacts change, not invented values.
2. **Hooks.** `useBookingScreen` reads the quote, then its request (loading, error, not-found; retry); a `bookQuote` function in `api/` makes the POST and sorts the answers into done, invalid (400), conflict (409) and failed; screens never call the client directly.
3. **Routing.** `/quotes/:id/book` moves inside the form's parent route (so "Get new quotes" can refill the form) and replaces the stand-in; `/bookings/:id` gets a small stand-in page that reads the booking number.
4. **The screen.** Summary (reusing screen 2's formatting functions), contact sections, instructions with counter, the filled-in checks, the one-click guard, the field-message mapping for 400, and the 409 flow (re-read the quote, then the right button).
5. **Style A** additions to `styles.css` using the existing variables; contrast checked for any new color.
6. **Checks.** `npm ci`, build, typecheck, lint, tests on a fresh copy; back-end suite and ruff; mutation checks (for example: a double click sends twice, the history entry is pushed instead of replaced, the 409 branch picks the button from message text, the instructions limit hard-coded, a 400 message shown under the wrong contact), each caught by its test.
7. **Screenshots** at phone and desktop widths for Graham; delivery as before: a patch verified on a copy and applied to his folder; Graham runs it, commits and pushes. The agent does not commit or push.

## Risks I will watch
- **Two bookings from one click:** the guard and case 5.
- **Typed values lost on a failure:** every failure case keeps them (cases 7, 8 and 10).
- **Reading the same quote twice:** the 409 flow reads it once more by design; tests count the calls.
- **Back-end assumptions:** if a needed field is missing I stop and ask rather than change the API quietly.

## Questions for Graham
None open: questions 1 to 6 are answered and recorded with his words in the spec.
