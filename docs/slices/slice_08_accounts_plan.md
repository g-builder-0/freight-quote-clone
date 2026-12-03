# Slice 8 plan: accounts and per-account isolation

A record, not an approval gate. Departures are written at the bottom.

## Steps
1. Spec drafted (`slice_08_accounts.md`); decisions D-004 to D-015 logged in `docs/decisions.md`.
2. Back-end tests first: `test_accounts_api.py` (cases 1 to 5, 11), `test_isolation.py` (cases 6 to 10), `test_accounts_migration.py` (case 12), additions to `test_openapi_schema.py` (case 14). See each fail for the right reason.
3. Model and migration: `QuoteRequest.owner` (foreign key to the user, required). Migration `0008_quote_request_owner`: add nullable, give existing rows to the legacy account, make required.
4. API: `quotes/accounts.py` (register, login, logout, me; sign-in check with CSRF on every session request, 401 instead of 403), default permission `IsAuthenticated`, `AllowAny` on the three helper views and the sign-in endpoints, querysets filtered through `quote_request__owner`.
5. Existing tests: one shared base class that creates a default shipper and signs in; `make_request` and the direct `QuoteRequest.objects.create` calls get an owner.
6. Settings: session and CSRF cookies, trusted origins for the Vite development address, `SameSite=Lax`.
7. Schema: `python manage.py spectacular --file docs/openapi.yaml`, `npm run generate:types`.
8. Front-end tests first (cases 15 to 20), then: `src/account/` (provider and hook), `SignInPage`, `CreateAccountPage`, the header, the redirect, `client.ts` (CSRF header, 401 callback), `fakeApi` default for `GET /api/auth/me/`.
9. Run everything; mutation checks; run the real app with two accounts and take screenshots; README, decisions, spec status.
10. Patch to Graham's folder; Graham commits and pushes (see CLAUDE.md section 4).

## Files
Back end: `quotes/models.py`, `quotes/migrations/0008_quote_request_owner.py`, `quotes/accounts.py` (new), `quotes/views.py`, `quotes/serializers.py`, `quotes/urls.py`, `quotes/schema_serializers.py`, `freight_quote_clone/settings.py`, `docs/openapi.yaml`, many test files.
Front end: `src/api/client.ts`, `src/api/schema.d.ts`, `src/account/*`, `src/pages/SignInPage.tsx`, `src/pages/CreateAccountPage.tsx`, `src/App.tsx`, `src/components/steps.ts`, `src/styles.css`, `src/test/fakeApi.ts`, new and changed tests.
Docs: `README.md`, `docs/decisions.md`, this plan and the spec.

## Decisions relied on
D-004 to D-015 (see `docs/decisions.md`, "Decisions with IDs").

## Departures from the plan
- The API documents a 400 on sign-in and register without a body, so the front end reads the error as an unknown value and maps it with `src/account/messages.ts` instead of using a generated type.
- `client.ts` gained `onSignedOut(listener)` for the mid-session 401 (the plan only named the middleware).
- Older screen tests now ignore the one `GET /api/auth/me/` call every page makes first.
