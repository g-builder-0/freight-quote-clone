# Slice 5 front end, screen 2: the quotes screen (implementation plan)

Status: APPROVED 2026-11-30 (questions 1 to 10 answered; step 0, the four messages, approved). Spec: `slice_05_screen_2_quotes.md`. Build in progress.

## Steps (tests first, as in the earlier slices)
0. **Wording first.** The four messages and their action labels (question 9) are approved by Graham before any screen code is written.
1. **Tests, red first.** Cases 1 to 12 as Vitest and Testing Library tests with a fake `fetch`; each fails before the code exists. The fake responses use the verified examples (the price preview worked examples for names and totals; the known-good request sample for the round trip), not invented values.
2. **Hooks.** `useQuoteRequest` (reads `GET /api/quote-requests/{id}/`) and `useQuotes` (reads the quotes and keeps only the newest set), each with loading, error and not-found states. Screens never call the client directly.
3. **Refill the form.** One function turns a saved request into form values (the reverse of `buildCreateBody`), with the round-trip test of case 9.
4. **Routing.** The quotes route moves inside the form's parent route, so its typed values stay in memory (question 2). "Change shipment" and "Get new quotes" use the saved request only when nothing is in memory.
5. **Screen 1 edit.** Forget the saved request id once its quotes are created, so an unchanged second press makes a new request (case 11).
6. **The screen.** Summary, date grid (stacked on a phone), quote cards, the details pop-up (reusing the keyboard, Escape and focus return of the help pop-up), the cannot-be-booked state, expiry text, and the four problem states.
7. **Style A** additions to `styles.css` using the existing variables, including the dimmed card and the "Expires today" color (contrast checked).
8. **Checks.** `npm ci`, build, typecheck, lint, tests on a fresh copy; the back-end suite and ruff; mutation checks (for example showing an older set, a wrong sort order, a missing reason, a create call on screen 2), each caught by its test.
9. **Screenshots** at phone and desktop widths for Graham, added to `docs/screenshots/`; delivery as before: a patch verified on a copy and applied to his folder; Graham runs it, commits and pushes. The agent does not commit or push.

## Risks I will watch
- **Duplicate quote sets.** Screen 2 never creates quotes; the screen 1 edit and case 11 keep one set per request.
- **Time zones.** Expiry times use the shipper's clock; the test fixes the clock and the zone so it cannot pass by luck.
- **Messages hard-coding API values.** The 7-day validity is never written in the screen; it shows `expires_at`.
- **Back-end changes.** None are planned. If a missing field turns up, I will stop and ask rather than change the API quietly.

## Questions for Graham
Questions 1 to 9 are answered and recorded with his words in the spec. None open. Questions 1 to 10 are answered and recorded with his words in the spec.
