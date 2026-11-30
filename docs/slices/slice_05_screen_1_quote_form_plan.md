# Slice 5 front end, screen 1: the quote request form (implementation plan)

Status: APPROVED 2026-11-30 (questions 1 to 9 answered; step 0, the six pop-up texts, approved). Spec: `slice_05_screen_1_quote_form.md`. Build in progress.

## Steps (tests first, as in the earlier slices)
0. **Pop-up wording first.** Draft the six pop-up texts (location type, liftgate, appointment, freight class, stackable, the estimate's line items) as a plain list, two or three sentences each, with no fee or limit the API owns; Graham approves or changes each before any screen code is written.
1. **Tests, red first.** Cases 1 to 10 as Vitest and Testing Library tests with a fake `fetch`; each fails before the code exists. The fake responses use the verified examples (class preview Case 1; the known-good sample request), not invented values.
2. **Hooks.** `useLimits` already exists. Add `useClassPreview` and `usePricePreview` (each waits for the shipper to pause and skips incomplete input) and a `createQuoteRequestAndQuotes` function the final button calls. Screens never call the client directly.
3. **Form state.** One parent component holds the values for both pages; the router gives page 1 `/` and page 2 `/items`; opening `/items` without page 1's values returns to `/` with a plain message.
4. **Page 1 and page 2** with the fields, radio groups, a state dropdown (51 codes) and ZIP text box, item blocks, the editable class list, the stackable checkbox, and the estimate panel.
5. **Messages.** One small module that turns each API 400 into plain words and falls back to the API's own message when no friendly version exists.
6. **Help pop-ups.** One reusable "?" pop-up (keyboard, Escape, focus return). The wording of each is written and shown to Graham before it goes in; until then the pop-ups are not built.
7. **Style A.** Extend `styles.css` with the form, rows, radio and button styles, using the existing variables; choose the error color and check its contrast.
8. **Checks.** `npm ci`, build, typecheck, lint, tests on a fresh copy; the back-end suite and ruff; mutation checks (for example a request body with a changed field, a quotes call made twice, a preview call made on incomplete input), each caught by its test.
9. **Screenshots** at phone and desktop widths for Graham, and delivery as before: a patch verified on a copy and applied to his folder; Graham runs it, commits and pushes. The agent does not commit or push.

## Risks I will watch
- **Duplicate quote sets.** Creating quotes twice produces two sets; the Q1 decision and Cases 6 and 8 exist to prevent it (a double click sends one request; a retry repeats only the quotes call).
- **Copies that can drift.** The state list and the ZIP pattern are copies of back-end data; Case 11 fails if either differs.
- **Preview calls on every keystroke.** The pause and the "inputs complete" check keep calls few; a test counts them.
- **Messages hard-coding API values.** Limits come from the limits endpoint; a test changes the fake limits and expects the message to change.
- **Back-end changes.** None are planned. If a missing field turns up (for example something the previews should return), I will stop and ask rather than change the API quietly.

## Questions for Graham
None open. Questions 1 to 9 and the six pop-up texts are answered and recorded with his words in the spec.
