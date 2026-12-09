# Slice 17 plan: Rate limits on sign-in and registration

A record, not an approval gate. Departures are written at the bottom.

## Steps
1. Spec drafted; decisions D-067 to D-073 logged.
2. Back end, tests first, in `quotes/throttling.py` (reusing the Slice 16 pieces): throttle classes keyed by hashed email and by address, with a minute and an hour rate each; `throttle_classes` on the login and register views; one change to the 429 handler so the wait is the longest of the limits exceeded and the wording is in minutes from 120 seconds. DRF stops at the first failing throttle, so check all of them and keep the largest wait.
3. Test setup: the account tests must start with an empty cache like the quoting tests do (`SignedInAPITestCase` already clears it; make sure the plain account test classes do too), and the real rates must not trip any existing test (case 14).
4. Front end, tests first: a "throttled" result with the seconds from `Retry-After` in `api/accountCalls.ts`; show it on `SignInPage` and `CreateAccountPage` using the existing form error area; reuse the Slice 16 `tooFastMessage` helper or a sibling in `account/messages` (not the quote-form wording).
5. Full checks; mutation checks (see the spec); real app with lowered rates and screenshots at desktop and phone width.
6. README, spec status; commit after Graham approves the message and file list; Graham pushes; clean-clone check.

## Files expected
Back end: `quotes/throttling.py`, `quotes/accounts.py`, `freight_quote_clone/settings.py`, `quotes/tests/test_sign_in_limits.py` (new), `docs/openapi.yaml`.
Front end: `api/schema.d.ts`, `api/accountCalls.ts`, `account/AccountForm.tsx` or the two pages, messages, new test file.
Docs: `README.md`, `docs/decisions.md`, this spec and plan, screenshots.

## Decisions relied on
D-012 (one sign-in message), D-064 (client address caveat), D-066 (front end shows the wait), D-067 to D-073.

## Departures from the plan
- **Test counts:** back end 707 to 758 (51 new, all in `test_sign_in_limits.py`; the Slice 16 and account tests were adjusted, none removed); front end 337 to 346 (9 new in `SignInThrottled.test.tsx`).
- `normalise_email` moved from `accounts.py` to `signin.py` to avoid a circular import (D-074).
- Limits count only POSTs (D-075); an unreadable (invalid JSON) body now answers the usual 400 "The email or password is not right." instead of DRF's parse-error text (D-076).
- The front end uses its own helper `attemptsMessage` in `account/messages.ts` instead of reusing the quote form's `tooFastMessage` (D-077).
- Slice 16 tests changed: `set_rates` merges into the shipped rates, login removed from the "never 429" list, the shipped-rates test no longer compares the whole dict, and the schema test now expects a 429 on login and register. The four plain account test classes now start with an empty cache (`CacheClearingAPITestCase`), otherwise the real rates tripped across the suite.
- Mutation checks: all ten caught, none survived (count by address only, email not normalised, only failures counted, password checked before the limit, a limited request signs in, registration not limited, no hourly limit, plain email in the key, wrong wait, front end ignoring 429); no new test was needed.
- Real run (lowered rates 3/min per email and 2/hour for registration, via a settings file outside the repo): the fourth attempt for an email, even with the right password, showed "Too many attempts. Try again in 59 seconds."; the third registration showed "60 minutes"; typed values kept and the button stayed usable. Screenshots `docs/screenshots/slice17_*`.
