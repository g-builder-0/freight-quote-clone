# Slice 17: Rate limits on sign-in and registration

Status: Built (2026-12-08); awaiting Graham's approval of the commit. Approved by Graham (2026-12-08). Graham chose it from the agent's menu ("let's do slice 17"). Slice 16 found that sign-in has no limit at all; this closes that gap using the same throttle code.

## Goal
Guessing a password, or making accounts in bulk, becomes slow enough to be pointless, without getting in the way of a shipper who mistypes a password a few times.

## In scope
- Limits on `POST /api/auth/login/` (per email and per client address) and `POST /api/auth/register/` (per client address), rates in settings (D-067 to D-070).
- A 429 with `Retry-After` and a plain message (D-071), described in the OpenAPI schema.
- Front end: the sign-in and create-account forms show the message (D-072).
- README: the limits and what they do not do.

## Out of scope
- Account lockout, an emailed unlock, a challenge or CAPTCHA, password reset, email confirmation, two-step sign-in.
- Hiding which emails have accounts when registering (D-073 records the gap).
- A shared cache and proxy configuration (the Slice 16 limits and README warnings apply here too).
- Any change to logout, `me`, the quoting limits or other endpoints.

## Rules
- Sign-in (all must allow the attempt): per email 5 a minute and 30 an hour; per client address 20 a minute and 100 an hour. Registration: 10 an hour per client address.
- Every attempt counts, whatever its result. The limit is checked before the password; a limited attempt is a 429 and signs nobody in, even with the right password.
- The email is lower-cased, trimmed and hashed for the count. A body with no readable email is counted by address only and otherwise behaves as today (400 "The email or password is not right.").
- Order of checks: the CSRF check first (403, as today), then the limits (429), then the password and the rest.
- The answer: 429, `Retry-After` in whole seconds (at least 1) that is the longest wait among the limits exceeded, and `{"detail": "Too many attempts. Try again in N seconds."}` (minutes when N is 120 or more, rounded up).

## Worked examples
Drafted by the agent from the rules; Graham to confirm or change.

1. Anne mistypes her password 4 times in a minute and gets it right on the 5th: signed in. All five answers are the usual ones.
2. A script tries 5 wrong passwords for anne@example.com in a minute; the 6th attempt, even with the correct password, is a 429 and nobody is signed in.
3. The same script tries `ANNE@example.com ` (other case, a space): it shares Anne's count and is limited too.
4. After the minute passes, Anne can sign in; if the hour limit was reached instead, the 429 says about how many minutes.
5. One address tries 20 different emails in a minute; the 21st attempt from that address is a 429, while another address signs in normally.
6. A sign-in with no email, or an email that is not text, is still a 400 with the usual message until the address limit is reached.
7. The 11th registration from one address in an hour is a 429 and creates no account.
8. While Anne is limited, quotes, bookings and "who am I" still work for anyone signed in.
9. On the page, a limited sign-in shows "Too many attempts. Try again in 40 seconds." The email and password stay in the form and Sign in works again.

## Numbered cases (each becomes a test)
Back end (tests use small rates, clear the cache between tests and patch the clock):
1. The 6th sign-in attempt in a minute for one email (from any addresses) is 429; five are allowed, successful or not.
2. Case and surrounding spaces in the email share one count.
3. The 31st attempt in an hour for one email is 429 although the minute limit is not reached.
4. One address: the 21st attempt in a minute for any emails is 429, and a second address is not affected; the 101st in an hour likewise.
5. A limited attempt with the correct password is 429, sets no session and creates no login.
6. A limited attempt does not check the password (the authentication function is not called).
7. A body with no readable email counts by address only and gives the usual 400 until the address limit.
8. Registration: the 11th attempt in an hour from one address is 429 and no account is created; the other address is not affected.
9. Logout, "who am I" and every other endpoint are never limited by these counts.
10. The 429 has `Retry-After` (whole seconds, at least 1) and the message; the wait is the longest of the exceeded limits; 120 seconds or more is written in minutes.
11. The cache keys contain no part of the email address.
12. After the window passes, sign-in works again.
13. The rates come from settings.
14. The Slice 16 quoting limits and their tests are unchanged.
15. A missing CSRF token is still a 403, before any limit.
16. OpenAPI: the 429 and `Retry-After` on both endpoints; `docs/openapi.yaml` and `schema.d.ts` regenerated.
Front end:
17. A 429 on sign-in shows the message with the wait, keeps the typed values, keeps the button usable and does not change who is signed in.
18. The same for create account.
19. A 429 without a readable `Retry-After` shows "Try again in a moment."
20. 400, network failures and success behave as before, including returning to the page the shipper came from after a later successful sign-in.

## Definition of done
Back-end and front-end checks pass (`manage.py test`, `makemigrations --check`, `ruff check`, `ruff format --check`, `npm test`, `typecheck`, `lint`, `build`); `docs/openapi.yaml` and `schema.d.ts` current; mutation checks (count by address only, email not normalised, only failures counted, password checked before the limit, a limited request signs in, registration not limited, no hourly limit, plain email in the key, front end ignoring 429, wrong wait) all caught; the real app run with lowered rates and photographed at desktop and phone width; README updated; a fresh clone passes everything.
