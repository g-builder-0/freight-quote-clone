# Slice 8: accounts and per-account isolation

Status: Built (2026-12-02). Built by the agent from Graham's request ("let's do the authentication slice") and his one answer: shippers sign in first, for everything.

## Goal
Every shipper has an account. A shipper must be signed in to use the site, and sees only their own quote requests, quotes, bookings, bill of lading, labels and tracking events. This closes the known limitation from Slice 1 ("anyone who knows or guesses a record's number can read or cancel it") and makes the domain rule "each shipper account sees only its own quotes and bookings" true.

## In scope
- Create an account (email and password), sign in, sign out, and ask who is signed in: `POST /api/auth/register/`, `POST /api/auth/login/`, `POST /api/auth/logout/`, `GET /api/auth/me/`.
- A signed-in browser session (cookie) with protection against forged requests (CSRF).
- Every quote request belongs to the account that created it. Quotes, bookings, the bill of lading, labels and events are reached through their quote request, so they belong to the same account.
- Not signed in: 401. Signed in but the record is another account's: 404, the same as a record that does not exist.
- Front end: a sign-in screen, a create-account screen, a header that shows who is signed in with a Sign out button, and a redirect to the sign-in screen from every other page when signed out. After signing in the shipper returns to the page they asked for.
- A migration that gives the quote requests that already exist to one inactive "legacy" account.

## Out of scope
- Email verification, password reset, changing email or password, deleting an account, "remember me", two-factor sign-in.
- Limits on repeated wrong passwords (no rate limiting).
- Roles other than shipper. Staff keep using the Django admin screen, which has its own sign-in and is unchanged.
- A list of "my quotes" or "my bookings" screen (the API can already list quote requests; it now lists only the signed-in account's).
- `limits`, `class-preview` and `price-preview` stay open: they read constants or calculate from what is sent and touch no record.

## Worked examples
Drafted by the agent from the domain rule; they hold no numbers to get wrong. Graham to confirm or change.

1. Anne creates an account with `anne@example.com` and a good password. She is signed in at once; `GET /api/auth/me/` returns `{"email": "anne@example.com"}`.
2. Anne creates a quote request and its quotes, books one, and reads the booking. All succeed.
3. Ben creates an account and asks for Anne's booking by its number. He gets 404, not her booking and not 403. He tries Anne's quote request, her quotes, her bill of lading, her labels, her events and cancelling her booking: 404 each time. Booking Anne's quote: 404.
4. Ben's quote request list is empty, and it never shows Anne's.
5. Someone not signed in asks for any record or tries to create one: 401 with a plain message.
6. Anne signs out. Her next request for a record is 401, and `GET /api/auth/me/` is 401.
7. Anne signs in with a wrong password: 400 with "The email or password is not right." The same message appears when the email has no account, so the answer does not reveal which emails exist.
8. Ben tries to create an account with `ANNE@example.com`: 400 "An account with this email already exists." (emails are compared without regard to capital letters).
9. A password that is too short, too common or all digits is refused with the reason in plain language.

## Numbered cases (each becomes a test)
1. Register: creates the account, signs in, returns the email; the email is stored in lower case; the password is stored hashed.
2. Register errors: missing or malformed email; password refused by the password rules; duplicate email in any capitalisation.
3. Login: right password signs in; wrong password and unknown email give the same 400 message.
4. Logout ends the session; `me` after logout is 401.
5. `me` is 401 when signed out and returns the email when signed in.
6. Every record endpoint is 401 when not signed in: create, list and retrieve quote requests; create and list quotes; retrieve a quote; book a quote; retrieve a booking, bill of lading, labels, events; cancel.
7. A new quote request is owned by the signed-in account; the owner cannot be set from the request body.
8. Isolation: for each of the endpoints in case 6, another account gets 404; the owner still gets the normal answer.
9. The quote request list holds only the signed-in account's requests.
10. `limits`, `class-preview` and `price-preview` still work when signed out.
11. A request that changes data from a signed-in session needs the CSRF token (403 without it); `register`, `login` and `logout` need it too; `me` sets the CSRF cookie.
12. The migration gives existing quote requests to one inactive legacy account and leaves no quote request without an owner.
13. The Django admin screen and the `advance_booking` command still work (they do not use the API's sign-in).
14. OpenAPI: the four auth operations are described, the record endpoints list a 401, and `docs/openapi.yaml` and `schema.d.ts` are regenerated.
15. Front end: signed out, any page redirects to the sign-in screen; after signing in the shipper lands on the page they asked for.
16. Front end: the sign-in and create-account forms show the API's messages next to the form; a wrong password does not clear the email.
17. Front end: the header shows the email and a Sign out button when signed in; Sign out returns to the sign-in screen.
18. Front end: a 401 in the middle of a session (for example the session expired) sends the shipper to the sign-in screen.
19. Front end: the sign-in screens and the step bar: the step bar is not shown on the sign-in and create-account screens.
20. Every non-GET request from the front end carries the CSRF token; this is done in `client.ts` only.

## Definition of done
`python manage.py test` and `ruff check .` and `ruff format --check .` pass; `npm test`, `npm run typecheck`, `npm run lint` and `npm run build` pass; the committed `docs/openapi.yaml` and `schema.d.ts` are current; the real app has been run: create an account, make a quote and a booking, sign out, sign in as a second account and fail to reach the first account's booking; mutation checks on the isolation rule and on the front-end redirect.

## Known limits recorded in the README
No email verification or password reset; no limit on wrong passwords; accounts cannot be changed or deleted; sessions use a cookie, so the front end and API must share one address (true in development through Vite and for a normal deployment behind one host).

## Built
All numbered cases are tests (backend 515 tests, front end 149). Checked in the running app through the Vite proxy: sign-in screen, create account (with the API's "too common" message under the field), header with email and Sign out, sign out back to the sign-in screen; a register call without the CSRF token gets 403; a second account gets 404 for the first account's booking, its bill of lading, labels, events, request, quotes and quote, and cannot cancel or book on them. Mutation checks: removing the owner filter on quotes fails 4 isolation tests; removing the front-end guard fails 7 account tests. Screenshots: `docs/screenshots/slice8_*.png`.
